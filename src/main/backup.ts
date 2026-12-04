import { app, dialog, type BrowserWindow } from 'electron'
import Database from 'better-sqlite3'
import { createReadStream, createWriteStream, existsSync, linkSync, mkdirSync } from 'node:fs'
import { link, mkdtemp, rm, stat } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { randomUUID, randomBytes } from 'node:crypto'
import { extract, pack } from 'tar-stream'
import { pipeline } from 'node:stream/promises'
import { z } from 'zod'
import type { Sqlite } from './database'
import type { Blobs } from './blobs'
import { AppFailure } from './failure'
import { checksum, compactSnapshot, decryptArchive, encryptArchive } from './backup-format'
import { openSecret, sealSecret, unwrapLocal, Vault, vaultMetadata, wrapLocal, writeVaultMetadata } from './vault'
import type { BackupCreation, BackupPreview } from '../shared/api'
import { readExportFolder, Settings } from './settings'

const sha = z.string().regex(/^[0-9a-f]{64}$/)
const manifestSchema = z.object({
  version: z.literal(1),
  database: sha,
  images: z.array(sha).max(200_000),
  vault: z.string().regex(/^[A-Za-z0-9+/]{43}=$/).nullable(),
  deleteKeys: z.record(z.uuid(), z.string().min(12).max(400)),
}).strict()
type Manifest = z.infer<typeof manifestSchema>
type Cell = null | string | number | bigint | Buffer
type Row = Record<string, Cell>
const storageTables = ['blobs', 'library_categories', 'clipboard_history', 'library_items', 'recycle_bin', 'upload_history', 'shortcut_bindings'] as const
const archiveLimit = 64 * 1024 ** 3

function rows(db: Sqlite, table: string) {
  return db.prepare('SELECT * FROM ' + table).iterate() as Iterable<Row>
}

function columns(db: Sqlite, table: string) {
  return (db.pragma('table_info(' + table + ')') as {name: string}[]).map(row => row.name)
}

function writer(db: Sqlite, table: string, ignore = false) {
  const names = columns(db, table)
  const statement = db.prepare(`INSERT ${ignore ? 'OR IGNORE ' : ''}INTO ${table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`)
  return (row: Row) => statement.run(...names.map(name => row[name] ?? null))
}

function ids(db: Sqlite, table: string) {
  return new Set([...rows(db, table)].map(row => String(row.id)))
}

function verifyCredentials(db:Sqlite,key:Buffer | undefined) {
  const records = db.prepare(`SELECT id,password_ciphertext,password_nonce FROM library_items
    WHERE item_type='credential'`).iterate() as Iterable<{id:string;password_ciphertext:Buffer;password_nonce:Buffer}>
  for (const record of records) {
    if (!key) throw new AppFailure('BACKUP_INVALID')
    try {
      openSecret(key,{...record,username:null}).fill(0)
    } catch {
      throw new AppFailure('BACKUP_INVALID')
    }
  }
}

export class Backups {
  private active: { id: string; directory: string; manifest: Manifest; owner: number; timer: NodeJS.Timeout } | undefined
  private preparation: {owner:number;controller:AbortController} | undefined
  private busy = false

  get inProgress() { return this.busy }

  constructor(private db: Sqlite, private blobs: Blobs, private vault: Vault, private changed: () => void,
    private labels: () => Record<string,string>, private stagingRoot: string) {}

  private async directory() {
    mkdirSync(this.stagingRoot,{recursive:true})
    return mkdtemp(join(this.stagingRoot, 'takwed-backup-'))
  }

  private prepare(window:BrowserWindow) {
    const controller = new AbortController()
    const abort = () => controller.abort()
    this.preparation = {owner:window.id,controller}
    window.once('closed',abort)
    window.once('hide',abort)
    return {
      signal:controller.signal,
      finish:() => {
        if (this.preparation?.controller === controller) this.preparation = undefined
        window.off('closed',abort)
        window.off('hide',abort)
      },
    }
  }

  async create(window: BrowserWindow, passphrase: string, confirmation: string):Promise<BackupCreation> {
    if (this.busy || passphrase !== confirmation) throw new AppFailure('VALIDATION_FAILED')
    this.busy = true
    const work = this.prepare(window)
    let scratch: string | undefined
    let pending: string | undefined
    let key: Buffer | undefined
    try {
      const authorize = this.vault.state().configured ? this.vault.authorize() : undefined
      const result = await dialog.showSaveDialog(window, {
        title: this.labels().backupCreate,
        defaultPath: join(app.getPath('documents'), 'TAKWED-' + new Date().toISOString().slice(0, 10) + '.tkwbackup'),
        filters: [{ name: 'TAKWED', extensions: ['tkwbackup'] }],
      })
      if (result.canceled || !result.filePath) return null
      work.signal.throwIfAborted()
      authorize?.()
      if (existsSync(result.filePath)) throw new AppFailure('SAVE_PATH_INVALID')
      scratch = await this.directory()
      pending = result.filePath + '.' + randomUUID() + '.tmp'
      const snapshot = join(scratch, 'profile.sqlite')
      await this.db.backup(snapshot)
      work.signal.throwIfAborted()
      authorize?.()
      if (authorize) key = Buffer.from(this.vault.sessionKey())
      const copy = new Database(snapshot, { fileMustExist: true })
      const manifest: Manifest = { version: 1, database: '', images: [], vault: null, deleteKeys: {} }
      try {
        const hasVault = copy.prepare('SELECT 1 FROM password_vault_meta').get()
        if (hasVault && !key) throw new AppFailure('VAULT_LOCKED')
        verifyCredentials(copy,key)
        manifest.vault = hasVault && key ? key.toString('base64') : null
        copy.prepare('DELETE FROM password_vault_meta').run()
        const wrappedKeys = copy.prepare('SELECT id,delete_key_wrapped FROM upload_history WHERE delete_key_wrapped IS NOT NULL')
          .all() as {id:string;delete_key_wrapped:Buffer}[]
        for (const row of wrappedKeys) {
          work.signal.throwIfAborted()
          const clear = await unwrapLocal(row.delete_key_wrapped)
          try { manifest.deleteKeys[row.id] = clear.toString('base64') } finally { clear.fill(0) }
        }
        copy.prepare('UPDATE upload_history SET delete_key_wrapped=NULL').run()
        copy.prepare('DELETE FROM backup_history').run()
        copy.prepare('DELETE FROM activity_events').run()
        copy.prepare('DELETE FROM blobs WHERE ref_count=0').run()
        manifest.images = (copy.prepare('SELECT hash FROM blobs').all() as {hash:string}[]).map(row => row.hash)
        copy.pragma('journal_mode = DELETE')
      } finally {
        copy.close()
      }
      await compactSnapshot(snapshot,work.signal)
      manifest.database = await checksum(snapshot)
      const tar = pack()
      // Cancellation can destroy the stream while encryption is still deriving the key.
      tar.on('error', () => undefined)
      const stop = () => tar.destroy(new Error('Backup cancelled'))
      const fill = async () => {
        tar.entry({name:'manifest.json',mode:0o600}, JSON.stringify(manifest))
        await this.packFile(tar, 'profile.sqlite', snapshot,work.signal)
        for (const hash of manifest.images) {
          work.signal.throwIfAborted()
          const file = this.blobs.path(hash)
          if (await checksum(file) !== hash) throw new AppFailure('BACKUP_INVALID')
          await this.packFile(tar, 'blobs/' + hash, file,work.signal)
        }
        tar.finalize()
      }
      work.signal.throwIfAborted()
      work.signal.addEventListener('abort',stop,{once:true})
      try {
        const tasks = await Promise.allSettled([
          encryptArchive(tar as unknown as AsyncIterable<Buffer>, passphrase, pending, work.signal).catch(error => {
            tar.destroy(error)
            throw error
          }),
          fill().catch(error => { tar.destroy(error); throw error }),
        ])
        const failed = tasks.find(task => task.status === 'rejected')
        if (failed) throw failed.reason
      } finally {
        work.signal.removeEventListener('abort',stop)
      }
      for await (const chunk of decryptArchive(pending, passphrase, work.signal)) {
        chunk.fill(0)
        work.signal.throwIfAborted()
      }
      const [info,digest] = await Promise.all([stat(pending),checksum(pending)])
      work.signal.throwIfAborted()
      work.finish()
      await link(pending, result.filePath)
      try {
        this.db.prepare(`INSERT INTO backup_history
          (id,file_path,format_version,schema_version,size_bytes,checksum_sha256,includes_passwords,validation_status,created_at)
          VALUES (?,?,1,'001-baseline',?,?,?,'valid',?)`)
          .run(randomUUID(), result.filePath, info.size, digest, Number(!!manifest.vault), new Date().toISOString())
        return { historyRecorded:true }
      } catch {
        return { historyRecorded:false }
      }
    } catch (error) {
      if (work.signal.aborted) return null
      throw error
    } finally {
      work.finish()
      key?.fill(0)
      if (pending) await rm(pending, { force: true }).catch(() => undefined)
      if (scratch) await rm(scratch, { recursive: true, force: true }).catch(() => undefined)
      this.busy = false
    }
  }

  private async packFile(tar: ReturnType<typeof pack>, name: string, path: string, signal:AbortSignal) {
    const { size } = await stat(path)
    signal.throwIfAborted()
    await pipeline(createReadStream(path), tar.entry({name, size, mode: 0o600}),{signal})
  }

  async cancel(owner?: number) {
    const work = this.preparation
    const pending = !!work && (owner === undefined || owner === work.owner)
    if (pending) work.controller.abort()
    const preview = await this.discardPreview(owner)
    return pending || preview
  }

  private async discardPreview(owner?:number) {
    if (!this.active || (owner !== undefined && this.active.owner !== owner)) return false
    const {directory, timer} = this.active
    this.active = undefined
    clearTimeout(timer)
    await rm(directory, { recursive: true, force: true }).catch(() => undefined)
    return true
  }

  async inspect(window: BrowserWindow, passphrase: string): Promise<BackupPreview | null> {
    if (this.busy) throw new AppFailure('BACKUP_INVALID')
    this.busy = true
    const work = this.prepare(window)
    let scratch: string | undefined
    try {
      const result = await dialog.showOpenDialog(window, {
        title: this.labels().backupRestore, properties: ['openFile'], filters: [{name:'TAKWED',extensions:['tkwbackup']}],
      })
      const source = result.filePaths[0]
      if (result.canceled || !source) return null
      work.signal.throwIfAborted()
      await this.discardPreview()
      scratch = await this.directory()
      const {seen,manifest} = await this.extract(source, passphrase, scratch, work.signal)
      const snapshot = join(scratch,'profile.sqlite')
      if (seen.size !== new Set(manifest.images).size + 2 || await checksum(snapshot) !== manifest.database) {
        throw new AppFailure('BACKUP_INVALID')
      }
      for (const hash of manifest.images) {
        work.signal.throwIfAborted()
        if (!seen.has(hash) || await checksum(join(scratch, hash)) !== hash) throw new AppFailure('BACKUP_INVALID')
      }
      const database = this.openSnapshot(snapshot)
      const count = (table: string, clause = '') =>
        (database.prepare('SELECT COUNT(*) AS count FROM ' + table + clause).get() as {count:number}).count
      let counts: Omit<BackupPreview,'id'>
      const key = manifest.vault ? Buffer.from(manifest.vault,'base64') : undefined
      try {
        const images = new Set((database.prepare('SELECT hash FROM blobs').all() as {hash:string}[]).map(row => row.hash))
        if (images.size !== manifest.images.length || manifest.images.some(hash => !images.has(hash))) throw new AppFailure('BACKUP_INVALID')
        counts = { history: count('clipboard_history'), library: count('library_items', " WHERE item_type<>'credential'"),
          credentials: count('library_items'," WHERE item_type='credential'"), includesVault:!!key, images: images.size,
          includesExportFolder:readExportFolder(database) !== null }
        verifyCredentials(database,key)
      } finally {
        key?.fill(0)
        database.close()
      }
      const id = randomUUID()
      const owner = window.id
      work.signal.throwIfAborted()
      this.active = {id,directory:scratch,manifest,owner,timer:setTimeout(() => void this.discardPreview(owner),5 * 60_000)}
      scratch = undefined
      return {id,...counts}
    } catch (error) {
      if (work.signal.aborted) return null
      if (error instanceof AppFailure) throw error
      throw new AppFailure('BACKUP_INVALID')
    } finally {
      work.finish()
      if (scratch) await rm(scratch,{recursive:true,force:true}).catch(() => undefined)
      this.busy = false
    }
  }

  private async extract(path: string, passphrase: string, directory: string, signal:AbortSignal) {
    const parser = extract()
    const seen = new Set<string>()
    let size = 0
    let manifest: Manifest | undefined
    let writing: Promise<void> | undefined
    parser.on('entry', (header, stream, next) => {
      const expected = header.name === 'manifest.json' || header.name === 'profile.sqlite'
        ? header.name : /^blobs\/([0-9a-f]{64})$/.exec(header.name)?.[1]
      const length = header.size ?? -1
      size += length
      if (!expected || seen.has(expected) || header.type !== 'file' || length < 0 || size > archiveLimit ||
          (expected === 'manifest.json' && length > 22_000_000) || (/^[0-9a-f]{64}$/.test(expected) && length > 52_428_800)) {
        parser.destroy(new Error('Invalid backup archive entry'))
        return
      }
      seen.add(expected)
      if (expected === 'manifest.json') {
        void (async () => {
          const chunks: Buffer[] = []
          try {
            for await (const chunk of stream) {
              if (!(chunk instanceof Uint8Array)) throw new Error('Invalid backup manifest data')
              chunks.push(Buffer.from(chunk))
            }
            const bytes = Buffer.concat(chunks)
            try { manifest = manifestSchema.parse(JSON.parse(bytes.toString('utf8'))) } finally { bytes.fill(0) }
            next()
          } catch (error) {
            next(error instanceof Error ? error : new Error('Invalid backup manifest'))
          } finally {
            for (const chunk of chunks) chunk.fill(0)
          }
        })()
        return
      }
      writing = pipeline(stream, createWriteStream(join(directory, expected), { flags: 'wx' }),{signal})
        .then(() => next(), error => next(error))
    })
    try {
      await pipeline(decryptArchive(path, passphrase, signal), parser,{signal})
    } finally {
      await writing
    }
    if (!manifest) throw new AppFailure('BACKUP_INVALID')
    return {seen,manifest}
  }

  private openSnapshot(file: string) {
    const db = new Database(file, { readonly: true, fileMustExist: true })
    try {
      const definitions = "SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name"
      if (JSON.stringify(db.prepare(definitions).all()) !== JSON.stringify(this.db.prepare(definitions).all())) {
        throw new AppFailure('BACKUP_UNSUPPORTED_VERSION')
      }
      if (db.pragma('quick_check', { simple:true }) !== 'ok' || (db.pragma('foreign_key_check') as unknown[]).length) {
        throw new AppFailure('BACKUP_INVALID')
      }
      const parents = new Map((db.prepare('SELECT id,parent_id FROM library_categories').all() as
        {id:string;parent_id:string|null}[]).map(row => [row.id,row.parent_id]))
      const checked = new Set<string>()
      for (const id of parents.keys()) {
        const path = new Set<string>()
        let member: string | null = id
        while (member && !checked.has(member)) {
          if (path.has(member)) throw new AppFailure('BACKUP_INVALID')
          path.add(member)
          member = parents.get(member) ?? null
        }
        for (const visited of path) checked.add(visited)
      }
      return db
    } catch (error) {
      db.close()
      throw error
    }
  }

  async restore(window: BrowserWindow, id: string, pin: string | undefined, mode: 'replace' | 'merge') {
    const stage = this.active
    if (this.busy || !stage || stage.id !== id || stage.owner !== window.id) throw new AppFailure('BACKUP_INVALID')
    const mergingLocalVault = !!stage.manifest.vault && mode === 'merge' && this.vault.state().configured
    if (stage.manifest.vault && !mergingLocalVault && !pin) throw new AppFailure('PIN_INVALID')
    const authorizeMerge = mergingLocalVault ? this.vault.authorize() : undefined
    this.busy = true
    const work = this.prepare(window)
    clearTimeout(stage.timer)
    this.active = undefined
    const oldKey = stage.manifest.vault ? Buffer.from(stage.manifest.vault, 'base64') : undefined
    let targetKey: Buffer | undefined
    let source: Sqlite | undefined
    const installed = new Set<string>()
    let committed = false
    try {
      let metadata: Awaited<ReturnType<typeof vaultMetadata>> | undefined
      if (oldKey) {
        if (mergingLocalVault) targetKey = Buffer.from(this.vault.sessionKey())
        else {
          if (!pin) throw new AppFailure('PIN_INVALID')
          targetKey = randomBytes(32)
          metadata = await vaultMetadata(pin,targetKey)
        }
      }
      work.signal.throwIfAborted()
      source = this.openSnapshot(join(stage.directory,'profile.sqlite'))
      const exportFolder = mode === 'replace' ? readExportFolder(source) : null
      const availableExportFolder = exportFolder && /^[a-z]:[\\/]/i.test(exportFolder) &&
        await stat(exportFolder).then(folder=>folder.isDirectory(),()=>false) ? exportFolder : null
      const uploadKeys = new Map<string, Buffer>()
      for (const [keyId, value] of Object.entries(stage.manifest.deleteKeys)) {
        work.signal.throwIfAborted()
        const secret = Buffer.from(value, 'base64')
        try { uploadKeys.set(keyId,await wrapLocal(secret)) } finally { secret.fill(0) }
      }
      // Install verified content-addressed files first. Until the DB transaction commits, any new files are unreferenced.
      for (const hash of stage.manifest.images) {
        work.signal.throwIfAborted()
        const target = this.blobs.path(hash)
        if (existsSync(target)) {
          if (await checksum(target) !== hash) throw new AppFailure('BACKUP_INVALID')
          continue
        }
        mkdirSync(dirname(target),{recursive:true})
        const pending = target + '.' + randomUUID() + '.tmp'
        try {
          await pipeline(createReadStream(join(stage.directory,hash)),createWriteStream(pending,{flags:'wx'}),{signal:work.signal})
          work.signal.throwIfAborted()
          try {
            linkSync(pending,target)
            installed.add(hash)
          } catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error
            if (await checksum(target) !== hash) throw new AppFailure('BACKUP_INVALID')
          }
        } finally {
          await rm(pending,{force:true}).catch(() => undefined)
        }
      }
      work.signal.throwIfAborted()
      authorizeMerge?.()
      if (mode === 'merge' && metadata && this.vault.state().configured) throw new AppFailure('VAULT_LOCKED')
      this.importRows(source,mode,oldKey,targetKey,metadata,uploadKeys,availableExportFolder)
      committed = true
      this.vault.lock()
      this.changed()
    } catch (error) {
      if (error instanceof AppFailure) throw error
      throw new AppFailure('RESTORE_FAILED')
    } finally {
      work.finish()
      source?.close()
      oldKey?.fill(0)
      targetKey?.fill(0)
      if (!committed) for (const hash of installed) {
        try { this.blobs.removeUntracked(hash) } catch { /* Preserve a file if its database state cannot be confirmed. */ }
      }
      await rm(stage.directory,{recursive:true,force:true}).catch(() => undefined)
      this.busy = false
    }
  }

  private importRows(source: Sqlite, mode: 'replace' | 'merge', oldKey: Buffer | undefined, targetKey: Buffer | undefined,
    metadata: Awaited<ReturnType<typeof vaultMetadata>> | undefined, uploadKeys: Map<string,Buffer>, exportFolder:string | null) {
    this.db.transaction(() => {
      const db = this.db
      db.pragma('defer_foreign_keys = ON')
      if (mode === 'replace') {
        for (const table of [...storageTables].reverse()) {
          if (table === 'library_categories') db.prepare('UPDATE library_categories SET parent_id=NULL').run()
          db.prepare('DELETE FROM ' + table).run()
        }
        db.prepare('DELETE FROM password_vault_meta').run()
        const settings = source.prepare("SELECT value_json FROM app_settings WHERE key='desktop'").get() as {value_json:string} | undefined
        if (settings) {
          const restored = new Settings(db,app.getPreferredSystemLanguages()).parseStored(settings.value_json)
          // Changes to Windows behavior require fresh consent on the destination.
          db.prepare(`INSERT OR REPLACE INTO app_settings (key,value_json,updated_at) VALUES ('desktop',?,?)`)
            .run(JSON.stringify({...restored,startup:false,replaceWinV:false,replacePrintScreen:false}),new Date().toISOString())
        }
        if (exportFolder) db.prepare(`INSERT OR REPLACE INTO app_settings (key,value_json,updated_at)
          VALUES ('quick-save-folder',?,?)`).run(JSON.stringify(exportFolder),new Date().toISOString())
        else db.prepare("DELETE FROM app_settings WHERE key='quick-save-folder'").run()
      }
      if (metadata) writeVaultMetadata(db, metadata)
      const names = new Map<string, Map<string,string>>()
      for (const table of storageTables.slice(1)) {
        const available = ids(db,table)
        const map = new Map<string,string>()
        for (const row of rows(source,table)) {
          const initial = z.uuid().parse(row.id)
          map.set(initial, available.has(initial) ? randomUUID() : initial)
        }
        names.set(table,map)
      }
      function mapped(table: string, id: Cell | undefined) {
        if (id == null) return null
        const result = names.get(table)?.get(String(id))
        if (!result) throw new AppFailure('BACKUP_INVALID')
        return result
      }
      for (const table of storageTables) {
        const save = writer(db,table,table === 'blobs' || table === 'shortcut_bindings')
        for (const row of rows(source,table)) {
          if (table === 'blobs') {
            sha.parse(row.hash)
            save(row)
            continue
          }
          const original = String(row.id)
          row.id = mapped(table,original)
          if (table === 'library_categories') {
            row.parent_id = mapped(table,row.parent_id)
            if (mode === 'merge') {
              const name = String(row.name)
              const conflict = db.prepare('SELECT 1 FROM library_categories WHERE parent_id IS ? AND name=? COLLATE NOCASE AND deleted_at IS NULL')
              for (let suffix=2; conflict.get(row.parent_id,row.name); suffix++) row.name = name.slice(0,150)+' ('+suffix+')'
            }
          }
          if (table === 'library_items') {
            row.category_id = mapped('library_categories',row.category_id)
            if (row.item_type === 'credential') {
              if (!Buffer.isBuffer(row.password_ciphertext) || !Buffer.isBuffer(row.password_nonce) || !oldKey || !targetKey) {
                throw new AppFailure('BACKUP_INVALID')
              }
              const plain = openSecret(oldKey,{id:original,username:null,password_ciphertext:row.password_ciphertext,password_nonce:row.password_nonce})
              try {
                const {encrypted,nonce} = sealSecret(targetKey,String(row.id),plain)
                row.password_ciphertext = encrypted
                row.password_nonce = nonce
                row.password_key_version = 1
              } finally { plain.fill(0) }
            }
          }
          if (table === 'recycle_bin') {
            const category = row.entity_type === 'category'
            row.entity_id = mapped(category ? 'library_categories' : 'library_items',row.entity_id)
            row.original_parent_id = mapped('library_categories',row.original_parent_id)
            const snapshot = z.object({title:z.string(),items:z.array(z.uuid()),categories:z.array(z.uuid())})
              .parse(JSON.parse(String(row.snapshot_json)))
            row.snapshot_json = JSON.stringify({title:snapshot.title,
              items:snapshot.items.map(id => mapped('library_items',id)),
              categories:snapshot.categories.map(id => mapped('library_categories',id))})
          }
          if (table === 'upload_history') row.delete_key_wrapped = uploadKeys.get(original) ?? null
          if (table === 'shortcut_bindings') {
            row.target_category_id = mapped('library_categories',row.target_category_id)
            if (row.scope === 'category' && row.target_category_id) row.action_id = 'category:' + String(row.target_category_id)
          }
          save(row)
        }
      }
      if ((db.pragma('foreign_key_check') as unknown[]).length) throw new AppFailure('BACKUP_INVALID')
      db.prepare(`UPDATE blobs SET ref_count=(SELECT count(*) FROM library_items WHERE blob_hash=blobs.hash)+
        (SELECT count(*) FROM clipboard_history WHERE blob_hash=blobs.hash)+
        (SELECT count(*) FROM upload_history WHERE thumbnail_blob_hash=blobs.hash)`).run()
    })()
  }
}


