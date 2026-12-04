import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import sharp from 'sharp'
import type { Sqlite } from './database'
import type { Blobs } from './blobs'
import type { UploadSummary } from '../shared/api'
import { AppFailure } from './failure'
import { unwrapLocal, wrapLocal } from './vault'

const endpoint = 'https://basepic.com/api/v1/images'
const externalImage = z.url().max(2048).refine(value => {
  const parsed = new URL(value)
  return parsed.protocol === 'https:' && parsed.hostname === 'basepic.com' &&
    !parsed.port && !parsed.username && !parsed.password
})
const providerResponse = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,80}$/i),
  page_url: externalImage,
  image_url: externalImage,
  delete_key: z.string().regex(/^[\x21-\x7e]{8,256}$/),
}).refine(value => isSharePage(value.page_url,value.id) && value.page_url !== value.image_url)

function isSharePage(value:string,id:string) {
  if (!URL.canParse(value)) return false
  const url=new URL(value)
  return /^[a-z0-9_-]{1,80}$/i.test(id) && url.pathname.replace(/\/$/,'') === '/'+id && !url.search && !url.hash
}

export class Uploads {
  private running: AbortController | null = null

  constructor(private db: Sqlite, private blobs: Blobs, private enabled: () => boolean, private changed: () => void) {}

  cancel() {
    this.running?.abort()
  }

  async checkConnectivity() {
    try {
      const response=await fetch('https://basepic.com/developers',{
        method:'HEAD',redirect:'error',signal:AbortSignal.timeout(8_000),
      })
      if (!response.ok) throw new Error('Provider did not respond')
    } catch {
      throw new AppFailure('UPLOAD_PROVIDER_ERROR',true)
    }
  }

  async send(flattened: Buffer, caller:AbortSignal) {
    if (!this.enabled()) throw new AppFailure('FORBIDDEN')
    if (this.running) throw new AppFailure('UPLOAD_PROVIDER_ERROR')
    const controller = new AbortController()
    const timeout = AbortSignal.timeout(90_000)
    const signal = AbortSignal.any([caller,controller.signal,timeout])
    this.running = controller
    try {
      // The capture service has already decoded, verified and stripped metadata from this PNG.
      const image = flattened
      if (image.length > 50_000_000) throw new AppFailure('UPLOAD_TOO_LARGE')
      // Test local encryption before making a public upload.
      await wrapLocal(Buffer.from('basepic'))
      signal.throwIfAborted()
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'image/png' }, body: new Uint8Array(image),
        signal,
        redirect: 'error',
      })
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined)
        if (response.status === 429) throw new AppFailure('UPLOAD_RATE_LIMITED', true)
        if (response.status === 413) throw new AppFailure('UPLOAD_TOO_LARGE')
        if (response.status === 415) throw new AppFailure('UPLOAD_UNSUPPORTED_FORMAT')
        throw new AppFailure('UPLOAD_PROVIDER_ERROR', true)
      }
      const parsed = providerResponse.safeParse(await this.readResponse(response,signal))
      if (!parsed.success) throw new AppFailure('UPLOAD_RESPONSE_INVALID')
      const { id, page_url, image_url, delete_key } = parsed.data
      const uploadId=randomUUID()
      try {
        const secret = Buffer.from(delete_key)
        try {
          const wrapped = await wrapLocal(secret)
          const thumbnail = await sharp(image).resize(180,180,{fit:'inside',withoutEnlargement:true})
            .png().toBuffer({resolveWithObject:true})
          signal.throwIfAborted()
          const now = new Date().toISOString()
          this.db.transaction(() => {
            const hash = this.blobs.put(thumbnail.data,thumbnail.info.width,thumbnail.info.height)
            this.db.prepare(`INSERT INTO upload_history
              (id,provider,remote_id,page_url,image_url,delete_key_wrapped,thumbnail_blob_hash,mime_type,size_bytes,uploaded_at,status,created_at)
              VALUES (?,'basepic',?,?,?,?,?,'image/png',?,?,'active',?)`)
              .run(uploadId, id, page_url, image_url, wrapped,hash,image.length,now,now)
            this.db.prepare('UPDATE blobs SET ref_count=ref_count+1 WHERE hash=?').run(hash)
          })()
        } finally {
          secret.fill(0)
        }
      } catch (error) {
        // Avoid leaving an untracked public image if writing its deletion key fails.
        await this.removeRemote(id, delete_key).catch(() => undefined)
        throw error
      }
      this.changed()
      return {uploadId,page:page_url}
    } catch (error) {
      if (error instanceof AppFailure) throw error
      if (controller.signal.aborted || caller.aborted) throw new AppFailure('UPLOAD_CANCELLED')
      if (timeout.aborted || (error instanceof Error && error.name === 'TimeoutError')) throw new AppFailure('UPLOAD_TIMEOUT',true)
      if (error instanceof TypeError && error.message === 'fetch failed') throw new AppFailure('UPLOAD_OFFLINE',true)
      throw new AppFailure('UPLOAD_PROVIDER_ERROR',true)
    } finally {
      this.running = null
    }
  }

  list(): UploadSummary[] {
    return this.db.prepare(`SELECT id,provider,page_url AS page,image_url AS image,uploaded_at AS date,size_bytes AS bytes,
      CASE WHEN thumbnail_blob_hash IS NOT NULL THEN 'takwed://app/media/' || thumbnail_blob_hash END AS thumbnail,
      CASE WHEN status='deleted' THEN 'deleted' ELSE 'active' END AS status FROM upload_history
      ORDER BY uploaded_at DESC LIMIT 500`).all() as UploadSummary[]
  }

  async act(id: string, mode: 'copyPage' | 'copyImage' | 'open' | 'deleteRemote' | 'forget',
    clipboard: (text: string) => Promise<void>, open: (url: string) => Promise<void>) {
    const row = this.db.prepare(`SELECT remote_id,page_url,image_url,delete_key_wrapped,status,thumbnail_blob_hash
      FROM upload_history WHERE id=? AND provider='basepic'`).get(id) as
      {remote_id:string;page_url:string;image_url:string;delete_key_wrapped:Buffer|null;status:string;thumbnail_blob_hash:string|null} | undefined
    if (!row) throw new AppFailure('ITEM_NOT_FOUND')
    if (mode === 'forget') {
      this.db.transaction(() => {
        this.db.prepare('DELETE FROM upload_history WHERE id=?').run(id)
        if (row.thumbnail_blob_hash) this.db.prepare('UPDATE blobs SET ref_count=ref_count-1 WHERE hash=? AND ref_count>0').run(row.thumbnail_blob_hash)
      })()
      this.changed()
    } else if (mode === 'deleteRemote') {
      if (!row.delete_key_wrapped || row.status === 'deleted') throw new AppFailure('UPLOAD_PROVIDER_ERROR')
      const secret = await unwrapLocal(row.delete_key_wrapped)
      try {
        await this.removeRemote(row.remote_id, secret.toString('utf8'))
        this.db.prepare(`UPDATE upload_history SET status='deleted', delete_key_wrapped=NULL,
          remote_deleted_at=? WHERE id=?`).run(new Date().toISOString(), id)
        this.changed()
      } finally {
        secret.fill(0)
      }
    } else {
      const url = externalImage.safeParse(mode === 'copyImage' ? row.image_url : row.page_url)
      if (!url.success || (mode !== 'copyImage' && !isSharePage(url.data,row.remote_id))) throw new AppFailure('UPLOAD_RESPONSE_INVALID')
      if (row.status === 'deleted') throw new AppFailure('ITEM_NOT_FOUND')
      if (mode === 'open') await open(url.data)
      else {
        try { await clipboard(url.data) } catch { throw new AppFailure('CLIPBOARD_UNAVAILABLE',true) }
      }
    }
  }

  private async removeRemote(id:string, key:string) {
    if (!/^[a-z0-9_-]{1,80}$/i.test(id)) throw new AppFailure('UPLOAD_RESPONSE_INVALID')
    const response = await fetch(endpoint + '/' + id, {
      method: 'DELETE', headers: { 'X-Delete-Key': key }, redirect: 'error', signal: AbortSignal.timeout(15_000),
    })
    await response.body?.cancel().catch(() => undefined)
    if (!response.ok) throw new AppFailure('UPLOAD_PROVIDER_ERROR', true)
  }

  private async readResponse(response:Response, signal:AbortSignal):Promise<unknown> {
    if (!response.body) throw new AppFailure('UPLOAD_RESPONSE_INVALID')
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let length = 0
    try {
      for (;;) {
        const {done,value} = await reader.read()
        if (done) break
        length += value.byteLength
        if (length > 32_768) throw new AppFailure('UPLOAD_RESPONSE_INVALID')
        chunks.push(value)
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      await reader.cancel().catch(() => undefined)
      signal.throwIfAborted()
      throw new AppFailure('UPLOAD_RESPONSE_INVALID')
    } finally {
      reader.releaseLock()
    }
  }
}

