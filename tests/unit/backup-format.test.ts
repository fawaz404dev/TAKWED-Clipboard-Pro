import { describe, expect, it } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sodium from 'libsodium-wrappers-sumo'
import { decryptArchive, encryptArchive } from '../../src/main/backup-format'

describe('portable backup authentication',() => {
  it('opens a legacy v1 libsodium archive with a mixed-script passphrase',async () => {
    const dir = await mkdtemp(join(tmpdir(),'takwed-crypto-legacy-'))
    try {
      await sodium.ready
      const file = join(dir,'legacy.tkwbackup')
      const passphrase = 'مفتاح اختباري 🖥 portable backup'
      const salt = Buffer.alloc(16,42)
      const key = sodium.crypto_pwhash(32,passphrase,salt,3,64 * 1024 * 1024,sodium.crypto_pwhash_ALG_ARGON2ID13)
      const {state,header} = sodium.crypto_secretstream_xchacha20poly1305_init_push(key)
      const auth = Buffer.concat([Buffer.from('TAKWED-BACKUP\x01'),salt,header])
      const plain = Buffer.from('legacy-v1-fixture')
      const frames = [[plain,sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE],
        [Buffer.alloc(0),sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL]] as const
      const bytes = frames.flatMap(([payload,tag]) => {
        const encrypted = sodium.crypto_secretstream_xchacha20poly1305_push(state,payload,auth,tag)
        const length = Buffer.alloc(4)
        length.writeUInt32BE(encrypted.byteLength)
        return [length,encrypted]
      })
      await writeFile(file,Buffer.concat([auth,...bytes]))
      const decoded:Buffer[] = []
      for await (const chunk of decryptArchive(file,passphrase)) decoded.push(chunk)
      expect(decoded).toEqual([plain])
    } finally { await rm(dir,{force:true,recursive:true}) }
  })

  it('does not create an encrypted archive after cancellation during derivation',async () => {
    const dir = await mkdtemp(join(tmpdir(),'takwed-crypto-abort-'))
    try {
      const path = join(dir,'cancelled.tkwbackup')
      const controller = new AbortController()
      const pending = encryptArchive((async function* () { yield Buffer.of(1) })(),'synthetic cancellation phrase',path,controller.signal)
      const cancel = setTimeout(() => controller.abort(),25)
      try { await expect(pending).rejects.toMatchObject({name:'AbortError'}) } finally { clearTimeout(cancel) }
      await expect(readFile(path)).rejects.toMatchObject({code:'ENOENT'})
    } finally { await rm(dir,{force:true,recursive:true}) }
  })
  it('rejects a wrong passphrase, tampering, trailing data, and truncation',async () => {
    const dir = await mkdtemp(join(tmpdir(),'takwed-crypto-'))
    try {
      const file = join(dir,'fixture.tkwbackup')
      const passphrase = 'a deliberately synthetic passphrase'
      const data = Buffer.alloc(1_250_000,42)
      await encryptArchive((async function*(){ yield data })(),passphrase,file)
      const read = async (password:string) => {
        const chunks:Buffer[] = []
        for await (const chunk of decryptArchive(file,password)) chunks.push(chunk)
        return Buffer.concat(chunks)
      }
      expect(await read(passphrase)).toEqual(data)
      await expect(read('wrong passphrase fixture')).rejects.toThrow()
      const backup=await readFile(file)
      const modified=Buffer.from(backup)
      modified[700] = modified[700]! ^ 0x80
      for (const bytes of [modified,backup.subarray(0,-1),Buffer.concat([backup,Buffer.of(10)])]) {
        await writeFile(file,bytes)
        await expect(read(passphrase)).rejects.toThrow()
      }
    } finally {
      await rm(dir,{force:true,recursive:true})
    }
  },20_000)
})
