import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Worker } from 'node:worker_threads'
import sodium from 'libsodium-wrappers-sumo'

const magic = Buffer.from('TAKWED-BACKUP\x01')
const maxChunk = 1024 * 1024

type BackupWork = {action:'derive';message:Uint8Array<ArrayBuffer>;salt:Uint8Array} | {action:'compact';path:string}

function runWorker(work:Extract<BackupWork,{action:'derive'}>,signal?:AbortSignal):Promise<Uint8Array>
function runWorker(work:Extract<BackupWork,{action:'compact'}>,signal?:AbortSignal):Promise<void>
async function runWorker(work:BackupWork,signal?:AbortSignal) {
  signal?.throwIfAborted()
  const workerPath = join(typeof __dirname === 'string' ? __dirname : join(process.cwd(),'src','main'),'backup-worker.cjs')
  const message = work.action === 'derive' ? work.message : undefined
  let worker:Worker
  try {
    worker = new Worker(workerPath,{workerData:work,transferList:message ? [message.buffer] : []})
  } catch (error) {
    message?.fill(0)
    throw error
  }
  let abort: (() => void) | undefined
  try {
    return await new Promise<Uint8Array | void>((resolve,reject) => {
      abort = () => reject(signal?.reason)
      signal?.addEventListener('abort',abort,{once:true})
      worker.once('error', () => reject(new Error('Backup worker failed')))
      worker.once('exit', () => reject(new Error('Backup worker exited before completing')))
      worker.once('message',(result?:Uint8Array) => {
        if (signal?.aborted) { result?.fill(0); reject(signal.reason) }
        else resolve(result)
      })
    })
  } finally {
    if (abort) signal?.removeEventListener('abort',abort)
    await worker.terminate()
  }
}

function derive(passphrase:string,salt:Uint8Array,signal?:AbortSignal) {
  signal?.throwIfAborted()
  return runWorker({action:'derive',message:new TextEncoder().encode(passphrase),salt:Uint8Array.from(salt)},signal)
}

export function compactSnapshot(path:string,signal:AbortSignal) {
  return runWorker({action:'compact',path},signal)
}

export async function encryptArchive(source: AsyncIterable<Buffer>, passphrase: string, path: string, signal?: AbortSignal) {
  await sodium.ready
  const salt = randomBytes(16)
  const key = await derive(passphrase, salt, signal)
  const { state, header } = (() => {
    try { return sodium.crypto_secretstream_xchacha20poly1305_init_push(key) } finally { key.fill(0) }
  })()
  const ad = Buffer.concat([magic, salt, header])
  function frame(chunk: Buffer, final = false) {
    const encrypted = sodium.crypto_secretstream_xchacha20poly1305_push(state, chunk, ad,
      final ? sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL : sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE)
    const length = Buffer.allocUnsafe(4)
    length.writeUInt32BE(encrypted.length)
    return Buffer.concat([length, encrypted])
  }
  async function * encode() {
    yield ad
    for await (const chunk of source) {
      for (let offset = 0; offset < chunk.length; offset += maxChunk) yield frame(chunk.subarray(offset, offset + maxChunk))
    }
    yield frame(Buffer.alloc(0), true)
  }
  await pipeline(encode(), createWriteStream(path, { flags: 'wx' }), { signal })
  const file = await open(path, 'r+')
  try { await file.sync() } finally { await file.close() }
}

export async function * decryptArchive(path: string, passphrase: string, signal?: AbortSignal) {
  await sodium.ready
  const file = await open(path, 'r')
  async function read(size: number, allowEof = false) {
    const bytes = Buffer.allocUnsafe(size)
    let offset = 0
    while (offset < size) {
      const { bytesRead } = await file.read(bytes, offset, size - offset, null)
      if (!bytesRead) {
        if (allowEof && !offset) return null
        throw new Error('Incomplete encrypted backup')
      }
      offset += bytesRead
    }
    return bytes
  }
  try {
    const overhead = sodium.crypto_secretstream_xchacha20poly1305_ABYTES
    const ad = (await read(magic.length + 16 + sodium.crypto_secretstream_xchacha20poly1305_HEADERBYTES))!
    if (!ad.subarray(0, magic.length).equals(magic)) throw new Error('Unsupported backup header')
    const key = await derive(passphrase, ad.subarray(magic.length, magic.length + 16), signal)
    const state = (() => {
      try { return sodium.crypto_secretstream_xchacha20poly1305_init_pull(ad.subarray(magic.length + 16), key) }
      finally { key.fill(0) }
    })()
    for (;;) {
      signal?.throwIfAborted()
      const length = (await read(4))!.readUInt32BE()
      if (length < overhead || length > maxChunk + overhead) throw new Error('Invalid encrypted backup frame')
      const frame = sodium.crypto_secretstream_xchacha20poly1305_pull(state, (await read(length))!, ad)
      if (!frame) throw new Error('Backup authentication failed')
      if (frame.tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL) {
        if (frame.message.length || await read(1, true)) throw new Error('Invalid backup ending')
        return
      }
      if (frame.tag !== sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE) throw new Error('Invalid backup tag')
      yield Buffer.from(frame.message)
    }
  } finally {
    await file.close()
  }
}

export async function checksum(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}
