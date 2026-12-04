import { randomUUID } from 'node:crypto'
import type { Sqlite } from './database'
import { AppFailure } from './failure'
import { recordPageSize } from '../shared/model'
import type { Category, RecordSummary, TrashedRecord } from '../shared/model'

type ContentKind = RecordSummary['type']
type CategoryStyle = Partial<Pick<Category,'description'|'color'|'icon'>>
export interface Payload {
  type: ContentKind
  text: string | null
  html: string | null
  rtf: string | null
  url: string | null
  blobHash: string | null
  title: string | null
}
interface RecordRow {
  id: string
  item_type: ContentKind
  title: string | null
  preview: string | null
  blob_hash: string | null
  stamp: string
  is_favorite: number
  is_pinned: number
  source: string | null
}
interface ClipboardRow {
  item_type: ContentKind
  title: string | null
  content_text: string | null
  content_html: string | null
  content_rtf: string | null
  url: string | null
  blob_hash: string | null
}

export interface RecordQuery {
  scope: 'history' | 'library'
  search: string
  type?: ContentKind
  category?: string | null
  favorite?: boolean
  pinned?: boolean
  oldest?: boolean
  offset: number
}
const day = 86_400_000
const previewLimit = 720

function matchQuery(search: string) {
  return [...search.matchAll(/[\p{L}\p{M}\p{N}_]+/gu)]
    .slice(0, 24).map(([term]) => '"' + term + '"*').join(' AND ')
}

function isPotentialSecret(content: string) {
  const trimmed = content.trim()
  return /^\S{16,128}$/.test(trimmed) && /[a-z]/.test(trimmed) &&
    /[A-Z]/.test(trimmed) && /[0-9]/.test(trimmed) && /[^\w]/.test(trimmed) &&
    !/^https?:\/\//i.test(trimmed)
}

export class Records {
  private lastObservedId: string | null = null

  constructor(private db: Sqlite, private now = () => Date.now()) {}

  interrupt() {
    this.lastObservedId = null
  }

  capture(payload: Payload, fingerprint: string, retention: number, source: string | null = null) {
    const now = new Date(this.now()).toISOString()
    const expiry = new Date(this.now() + day * retention).toISOString()
    const id = this.db.transaction(() => {
      if (this.lastObservedId) {
        const updated = this.db.prepare(`UPDATE clipboard_history
          SET last_copied_at=?, expires_at=?, consecutive_copy_count=consecutive_copy_count+1
          WHERE id=? AND fingerprint=?`).run(now, expiry, this.lastObservedId, fingerprint)
        if (updated.changes) return this.lastObservedId
      }
      const id = randomUUID()
      const preview = payload.text?.slice(0, previewLimit) ?? ''
      const sensitive = payload.text !== null && isPotentialSecret(payload.text)
      this.db.prepare(`INSERT INTO clipboard_history
        (id, item_type, title, safe_preview, search_preview, search_text, search_url, source_app_name,
         content_text, content_html, content_rtf, url, blob_hash, fingerprint, is_sensitive,
         first_copied_at, last_copied_at, expires_at, created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        id, payload.type, payload.title, sensitive ? '' : preview, sensitive ? '' : preview,
        sensitive ? null : payload.text?.slice(0, 100_000) ?? null, payload.url, source,
        payload.text, payload.html, payload.rtf, payload.url, payload.blobHash,
        fingerprint, Number(sensitive), now, now, expiry, now,
      )
      this.recountBlob(payload.blobHash)
      return id
    })()
    this.lastObservedId = id
    return id
  }

  list(query: RecordQuery, mask: boolean, limit=recordPageSize): RecordSummary[] {
    const history = query.scope === 'history'
    const table = history ? 'clipboard_history' : 'library_items'
    const fts = history ? 'history_fts' : 'library_fts'
    const filter = [history ? '1=1' : "t.deleted_at IS NULL AND t.item_type <> 'credential'"]
    const params: Array<string | number | null> = []
    const terms = matchQuery(query.search)
    if (terms) {
      filter.push(`t.rowid IN (SELECT rowid FROM ${fts} WHERE ${fts} MATCH ?)`)
      params.push(terms)
    } else if (query.search.trim()) {
      filter.push('0=1')
    }
    if (query.type) {
      filter.push('t.item_type=?')
      params.push(query.type)
    }
    if (!history && query.category !== undefined) {
      filter.push('t.category_id IS ?')
      params.push(query.category)
    }
    if (!history && query.favorite) filter.push('t.is_favorite=1')
    if (!history && query.pinned) filter.push('t.is_pinned=1')
    const preview = history
      ? mask ? "CASE WHEN t.is_sensitive=1 THEN '••••••••' ELSE t.safe_preview END"
        : 'substr(t.content_text,1,720)'
      : 'substr(t.content_text,1,720)'
    const sort = history ? 't.last_copied_at' : 't.updated_at'
    const pinnedFirst = history ? '' : 't.is_pinned DESC,'
    const rows = this.db.prepare(`SELECT t.id,t.item_type,t.title,${preview} AS preview,
      t.blob_hash,${sort} AS stamp,${history ? 't.source_app_name' : 'NULL'} AS source,
      ${history ? '0 AS is_favorite,0 AS is_pinned' : 't.is_favorite,t.is_pinned'}
      FROM ${table} t WHERE ${filter.join(' AND ')}
      ORDER BY ${pinnedFirst}${sort} ${query.oldest ? 'ASC' : 'DESC'},t.rowid DESC LIMIT ? OFFSET ?`)
      .all(...params,limit,query.offset) as RecordRow[]
    return rows.map(row => ({
      id: row.id,
      type: row.item_type,
      title: row.title,
      preview: row.preview ?? '',
      image: row.blob_hash ? `takwed://app/media/${row.blob_hash}` : null,
      timestamp: row.stamp,
      source: row.source ?? undefined,
      favorite: !!row.is_favorite,
      pinned: !!row.is_pinned,
    }))
  }

  get(scope: RecordQuery['scope'], id: string): Payload {
    const history = scope === 'history'
    const table = history ? 'clipboard_history' : 'library_items'
    const row = this.db.prepare(`SELECT item_type,title,content_text,content_html,content_rtf,url,blob_hash
      FROM ${table} WHERE id=? ${history ? '' : "AND deleted_at IS NULL AND item_type <> 'credential'"}`)
      .get(id) as ClipboardRow | undefined
    if (!row) throw new AppFailure('ITEM_NOT_FOUND')
    return {
      type: row.item_type,
      title: row.title,
      text: row.content_text,
      html: row.content_html,
      rtf: row.content_rtf,
      url: row.url,
      blobHash: row.blob_hash,
    }
  }

  deleteHistory(ids: string[] | null) {
    this.db.transaction(() => {
      if (ids === null) {
        this.db.prepare('DELETE FROM clipboard_history').run()
      } else {
        const remove = this.db.prepare('DELETE FROM clipboard_history WHERE id=?')
        for (const id of ids) remove.run(id)
      }
      this.recountAllBlobs()
    })()
  }

  private retentionCutoffs(historyDays:number,recycleDays:number) {
    const now = this.now()
    return [new Date(now - historyDays * day).toISOString(),new Date(now - recycleDays * day).toISOString()] as const
  }

  retentionImpact(historyDays:number,recycleDays:number) {
    return this.db.prepare(`SELECT
      (SELECT count(*) FROM clipboard_history WHERE last_copied_at<=?) AS history,
      (SELECT count(*) FROM recycle_bin WHERE deleted_at<=?) AS recycle`)
      .get(...this.retentionCutoffs(historyDays,recycleDays)) as {history:number;recycle:number}
  }

  expire(historyDays: number, recycleDays: number, updateDates = false) {
    this.db.transaction(() => {
      const [historyCutoff,recycleCutoff] = this.retentionCutoffs(historyDays,recycleDays)
      const history = this.db.prepare('DELETE FROM clipboard_history WHERE last_copied_at<=?').run(historyCutoff)
      const trashed = this.db.prepare('SELECT id FROM recycle_bin WHERE deleted_at<=?').all(recycleCutoff) as { id: string }[]
      for (const entry of trashed) this.purgeTrash(entry.id,false)
      if (history.changes || trashed.length) this.recountAllBlobs()
      if (updateDates) {
        this.db.prepare("UPDATE clipboard_history SET expires_at=strftime('%Y-%m-%dT%H:%M:%fZ',last_copied_at,?)")
          .run(`+${historyDays} days`)
        this.db.prepare("UPDATE recycle_bin SET expires_at=strftime('%Y-%m-%dT%H:%M:%fZ',deleted_at,?)")
          .run(`+${recycleDays} days`)
      }
    })()
  }

  categories(): Category[] {
    return this.db.prepare(`SELECT id,parent_id AS parentId,name,description,color_token AS color,icon_key AS icon FROM library_categories
      WHERE deleted_at IS NULL ORDER BY sort_order,name COLLATE NOCASE`).all() as Category[]
  }

  private checkCategory(id: string | null) {
    if (id !== null && !this.db.prepare('SELECT 1 FROM library_categories WHERE id=? AND deleted_at IS NULL').get(id)) {
      throw new AppFailure('CATEGORY_NOT_FOUND')
    }
  }

  private availableCategoryName(name: string, parent: string | null, ignore: string | null = null) {
    const select = this.db.prepare(`SELECT 1 FROM library_categories
      WHERE parent_id IS ? AND name=? COLLATE NOCASE AND id IS NOT ? AND deleted_at IS NULL`)
    let candidate = name
    for (let suffix = 2; select.get(parent, candidate, ignore); suffix++) {
      candidate = `${name.slice(0, 150)} (${suffix})`
    }
    return candidate
  }

  createCategory(name: string, parent: string | null, style?:CategoryStyle) {
    this.checkCategory(parent)
    if (this.availableCategoryName(name, parent) !== name) throw new AppFailure('MOVE_CONFLICT')
    return this.insertCategory(name, parent,style)
  }

  private insertCategory(name: string, parent: string | null, style?:CategoryStyle) {
    const id = randomUUID()
    const timestamp = new Date(this.now()).toISOString()
    this.db.prepare(`INSERT INTO library_categories (id,parent_id,name,description,icon_key,color_token,created_at,updated_at,sort_order)
      VALUES (?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(sort_order)+1,0) FROM library_categories WHERE parent_id IS ?))`)
      .run(id,parent,name,style?.description || null,style?.icon ?? 'folder',style?.color ?? 'brand.primary',timestamp,timestamp,parent)
    return id
  }

  subtree(id: string, activeOnly: boolean): string[] {
    return (this.db.prepare(`WITH RECURSIVE tree(id,depth) AS (
      SELECT id,0 FROM library_categories WHERE id=? ${activeOnly ? 'AND deleted_at IS NULL' : ''}
      UNION ALL SELECT child.id,tree.depth+1 FROM library_categories child JOIN tree ON child.parent_id=tree.id
      ${activeOnly ? 'WHERE child.deleted_at IS NULL' : ''}
    ) SELECT id FROM tree ORDER BY depth`).all(id) as { id: string }[]).map(row => row.id)
  }

  updateCategory(id: string, parent: string | null, name: string, style?:CategoryStyle) {
    this.checkCategory(id)
    this.checkCategory(parent)
    if (parent && this.subtree(id, true).includes(parent)) throw new AppFailure('CATEGORY_CYCLE')
    if (this.availableCategoryName(name, parent, id) !== name) throw new AppFailure('MOVE_CONFLICT')
    this.db.prepare(`UPDATE library_categories SET
      sort_order=CASE WHEN parent_id IS ? THEN sort_order ELSE
        (SELECT COALESCE(MAX(sort_order)+1,0) FROM library_categories WHERE parent_id IS ?) END,
      parent_id=?,name=?,description=COALESCE(?,description),icon_key=COALESCE(?,icon_key),
      color_token=COALESCE(?,color_token),updated_at=? WHERE id=?`)
      .run(parent,parent,parent,name,style?.description ?? null,style?.icon ?? null,style?.color ?? null,new Date(this.now()).toISOString(),id)
  }

  reorderCategory(id:string, direction:'previous'|'next') {
    this.checkCategory(id)
    this.db.transaction(() => {
      const siblings=(this.db.prepare(`SELECT id FROM library_categories
        WHERE deleted_at IS NULL AND parent_id IS (SELECT parent_id FROM library_categories WHERE id=?)
        ORDER BY sort_order,name COLLATE NOCASE,id`).all(id) as {id:string}[]).map(row => row.id)
      const from=siblings.indexOf(id)
      const to=from+(direction==='previous' ? -1 : 1)
      if (to<0 || to>=siblings.length) return
      siblings[from]=siblings[to]!
      siblings[to]=id
      const position=this.db.prepare('UPDATE library_categories SET sort_order=? WHERE id=?')
      siblings.forEach((category,index)=>position.run(index,category))
    })()
  }

  duplicateCategory(id: string, parent: string | null) {
    this.checkCategory(id)
    this.checkCategory(parent)
    return this.db.transaction(() => {
      const ids = new Map<string, string>()
      const categories = new Map(this.categories().map(row => [row.id, row]))
      for (const original of this.subtree(id, true)) {
        const category = categories.get(original)
        if (!category) throw new AppFailure('CATEGORY_NOT_FOUND')
        const destination = original === id ? parent : ids.get(category.parentId ?? '') ?? null
        const duplicate = this.insertCategory(this.availableCategoryName(category.name, destination),destination,category)
        ids.set(original, duplicate)
        const source = this.db.prepare(`SELECT id FROM library_items
          WHERE category_id=? AND deleted_at IS NULL AND item_type<>'credential'`).all(original) as { id: string }[]
        for (const item of source) this.duplicateItem(item.id, duplicate)
      }
      return ids.get(id) as string
    })()
  }

  insertItem(payload: Payload, category: string | null, flags?: { is_favorite: number; is_pinned: number }) {
    this.checkCategory(category)
    const id = randomUUID()
    const time = new Date(this.now()).toISOString()
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO library_items
        (id,category_id,item_type,title,content_text,content_html,content_rtf,url,blob_hash,
         is_favorite,is_pinned,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        id, category, payload.type, payload.title || payload.text?.trim().slice(0, 90) || '',
        payload.text, payload.html, payload.rtf, payload.url, payload.blobHash,
        flags?.is_favorite ?? 0, flags?.is_pinned ?? 0, time, time,
      )
      this.recountBlob(payload.blobHash)
    })()
    return id
  }

  updateItem(id: string, title: string, value?: string, canonicalUrl?:string) {
    const payload = this.get('library', id)
    const text = payload.type === 'image' ? payload.text : value ?? payload.text
    const url = canonicalUrl ?? payload.url
    const preserveRich = text === payload.text
    this.db.prepare(`UPDATE library_items SET title=?,content_text=?,url=?,content_html=?,content_rtf=?,updated_at=?
      WHERE id=?`).run(title, text, url, preserveRich ? payload.html : null, preserveRich ? payload.rtf : null,
      new Date(this.now()).toISOString(), id)
  }

  duplicateItem(id: string, category: string | null) {
    const flags = this.db.prepare('SELECT is_favorite,is_pinned FROM library_items WHERE id=?').get(id) as
      { is_favorite: number; is_pinned: number } | undefined
    return this.insertItem(this.get('library', id), category, flags)
  }

  moveItems(ids: string[], category: string | null) {
    this.checkCategory(category)
    this.db.transaction(() => {
      const update = this.db.prepare('UPDATE library_items SET category_id=?,updated_at=? WHERE id=?')
      const stamp = new Date(this.now()).toISOString()
      for (const id of ids) {
        this.get('library', id)
        update.run(category, stamp, id)
      }
    })()
  }

  setFlag(id: string, flag: 'favorite' | 'pinned', value: boolean) {
    this.get('library', id)
    const field = flag === 'favorite' ? 'is_favorite' : 'is_pinned'
    this.db.prepare(`UPDATE library_items SET ${field}=? WHERE id=?`).run(Number(value), id)
  }

  applyBulk(ids:string[],operation:'favorite'|'unfavorite'|'duplicate',category?:string|null) {
    this.db.transaction(() => {
      for (const id of ids) {
        if (operation === 'duplicate') this.duplicateItem(id,category ?? null)
        else this.setFlag(id,'favorite',operation === 'favorite')
      }
    })()
  }

  trash(type: TrashedRecord['type'], ids: string[], retention: number) {
    const deletedAt = new Date(this.now()).toISOString()
    const expiresAt = new Date(this.now() + day * retention).toISOString()
    this.db.transaction(() => {
      for (const id of ids) {
        let title: string
        let snapshot: { categories: string[]; items: string[] }
        if (type === 'category') {
          const category = this.categories().find(row => row.id === id)
          if (!category) throw new AppFailure('CATEGORY_NOT_FOUND')
          title = category.name
          const categories = this.subtree(id, true)
          const items = this.db.prepare(`SELECT id FROM library_items WHERE deleted_at IS NULL
            AND category_id IN (SELECT value FROM json_each(?))`).all(JSON.stringify(categories)) as {id:string}[]
          snapshot = { categories, items: items.map(row => row.id) }
        } else {
          title = this.get('library', id).title ?? ''
          snapshot = { categories: [], items: [id] }
        }
        this.markTrash(snapshot, deletedAt)
        this.db.prepare(`INSERT INTO recycle_bin
          (id,entity_type,entity_id,snapshot_json,deleted_at,expires_at) VALUES (?,?,?,?,?,?)`)
          .run(randomUUID(), type, id, JSON.stringify({ ...snapshot, title }), deletedAt, expiresAt)
      }
    })()
  }

  private markTrash(snapshot: {categories: string[]; items: string[]}, deletedAt: string | null) {
    for (const [table, ids] of [
      ['library_categories', snapshot.categories], ['library_items', snapshot.items],
    ] as const) {
      this.db.prepare(`UPDATE ${table} SET deleted_at=? WHERE id IN (SELECT value FROM json_each(?))`)
        .run(deletedAt, JSON.stringify(ids))
    }
  }

  listTrash(): TrashedRecord[] {
    return this.db.prepare(`SELECT id,entity_type AS type,json_extract(snapshot_json,'$.title') AS title,
      deleted_at AS deletedAt,expires_at AS expiresAt FROM recycle_bin ORDER BY deleted_at DESC LIMIT 600`)
      .all() as TrashedRecord[]
  }

  private trashSnapshot(id: string) {
    const record = this.db.prepare('SELECT entity_type,entity_id,snapshot_json FROM recycle_bin WHERE id=?')
      .get(id) as {entity_type: string; entity_id: string; snapshot_json: string} | undefined
    if (!record) throw new AppFailure('ITEM_NOT_FOUND')
    return { ...record, snapshot: JSON.parse(record.snapshot_json) as {categories: string[]; items: string[]} }
  }

  restoreTrash(id: string) {
    this.db.transaction(() => {
      const {entity_type, entity_id, snapshot} = this.trashSnapshot(id)
      const category = entity_type === 'category'
      const table = category ? 'library_categories' : 'library_items'
      const parent = category ? 'parent_id' : 'category_id'
      const row = this.db.prepare(`SELECT ${parent} AS parent ${category ? ',name' : ''} FROM ${table} WHERE id=?`)
        .get(entity_id) as { parent: string | null; name?: string } | undefined
      if (!row) throw new AppFailure('ITEM_NOT_FOUND')
      const destination = this.categories().some(item => item.id === row.parent) ? row.parent : null
      this.db.prepare(`UPDATE ${table} SET ${parent}=? WHERE id=?`).run(destination, entity_id)
      if (category && row.name) this.db.prepare('UPDATE library_categories SET name=? WHERE id=?')
        .run(this.availableCategoryName(row.name, destination, entity_id), entity_id)
      this.markTrash(snapshot, null)
      this.db.prepare('DELETE FROM recycle_bin WHERE id=?').run(id)
    })()
  }

  purgeTrash(id: string, recount = true) {
    this.db.transaction(() => {
      const {snapshot} = this.trashSnapshot(id)
      this.db.prepare('DELETE FROM library_items WHERE id IN (SELECT value FROM json_each(?))')
        .run(JSON.stringify(snapshot.items))
      const nullItems = this.db.prepare('UPDATE library_items SET category_id=NULL WHERE category_id=?')
      const nullCategories = this.db.prepare('UPDATE library_categories SET parent_id=NULL WHERE parent_id=?')
      const remove = this.db.prepare('DELETE FROM library_categories WHERE id=?')
      for (const category of snapshot.categories.reverse()) {
        nullItems.run(category)
        nullCategories.run(category)
        remove.run(category)
      }
      this.db.prepare('DELETE FROM recycle_bin WHERE id=?').run(id)
      if (recount) this.recountAllBlobs()
    })()
  }

  emptyTrash() {
    this.db.transaction(() => {
      const rows = this.db.prepare('SELECT id FROM recycle_bin').all() as {id:string}[]
      for (const row of rows) this.purgeTrash(row.id,false)
      if (rows.length) this.recountAllBlobs()
    })()
  }

  private recountBlob(hash: string | null) {
    if (hash) this.db.prepare(`UPDATE blobs SET ref_count =
      (SELECT COUNT(*) FROM clipboard_history WHERE blob_hash=blobs.hash) +
      (SELECT COUNT(*) FROM library_items WHERE blob_hash=blobs.hash) +
      (SELECT COUNT(*) FROM upload_history WHERE thumbnail_blob_hash=blobs.hash) WHERE hash=?`).run(hash)
  }

  recountAllBlobs() {
    this.db.prepare(`UPDATE blobs SET ref_count =
      (SELECT COUNT(*) FROM clipboard_history WHERE blob_hash=blobs.hash) +
      (SELECT COUNT(*) FROM library_items WHERE blob_hash=blobs.hash) +
      (SELECT COUNT(*) FROM upload_history WHERE thumbnail_blob_hash=blobs.hash)`).run()
  }
}

