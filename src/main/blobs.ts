import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, existsSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Sqlite } from './database'

export class Blobs {
  constructor(private db: Sqlite, private root: string) {}

  path(hash: string) {
    return join(this.root, hash.slice(0, 2), hash + '.png')
  }

  put(bytes: Buffer, width: number, height: number) {
    const hash = createHash('sha256').update(bytes).digest('hex')
    const destination = this.path(hash)
    if (!existsSync(destination)) {
      mkdirSync(join(this.root, hash.slice(0, 2)), { recursive: true })
      const temp = destination + '.' + randomUUID() + '.tmp'
      try {
        writeFileSync(temp, bytes, { flag: 'wx' })
        renameSync(temp, destination)
      } finally {
        rmSync(temp, { force: true })
      }
    }
    this.db.prepare(`INSERT OR IGNORE INTO blobs
      (hash,relative_path,mime_type,size_bytes,width,height,created_at) VALUES (?,?,'image/png',?,?,?,?)`)
      .run(hash, hash.slice(0, 2) + '/' + hash + '.png', bytes.length, width, height, new Date().toISOString())
    return hash
  }

  referenced(hash: string) {
    return !!this.db.prepare('SELECT 1 FROM blobs WHERE hash=? AND ref_count>0').get(hash)
  }

  removeUntracked(hash:string) {
    if (!this.db.prepare('SELECT 1 FROM blobs WHERE hash=?').get(hash)) rmSync(this.path(hash),{force:true})
  }

  sweep() {
    const removable = this.db.prepare(`SELECT hash FROM blobs
      WHERE ref_count=0 AND NOT EXISTS (SELECT 1 FROM clipboard_history WHERE blob_hash=blobs.hash)
        AND NOT EXISTS (SELECT 1 FROM library_items WHERE blob_hash=blobs.hash)
        AND NOT EXISTS (SELECT 1 FROM upload_history WHERE thumbnail_blob_hash=blobs.hash)
      LIMIT 500`).all() as {hash:string}[]
    const prune = this.db.prepare('DELETE FROM blobs WHERE hash=? AND ref_count=0')
    let removed = 0
    for (const {hash} of removable) {
      if (!/^[a-f0-9]{64}$/.test(hash)) continue
      try { rmSync(this.path(hash),{force:true}) } catch { continue }
      removed += prune.run(hash).changes
    }
    return removed
  }
}
