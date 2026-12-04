import { randomUUID } from 'node:crypto'
import type { AppErrorCode } from '../../contracts/errors'
import type { Sqlite } from './database'
import { AppFailure } from './failure'
import type { ExtraShortcut, ShortcutTarget } from '../shared/api'
import { parseShortcut } from '../shared/shortcut'

export function normalizeShortcut(value: string) {
  const result = parseShortcut(value)
  if ('error' in result) throw new AppFailure(result.error)
  return result.accelerator
}

interface NativeShortcuts {
  register(accelerator: string, callback: () => void): boolean
  unregister(accelerator: string): void
  isRegistered(accelerator: string): boolean
}

export class ShortcutRegistry {
  private bindings = new Map<string,string>()

  constructor(private native: NativeShortcuts, private enabled: boolean,
    private dispatch: (target:string, accelerator:string) => void) {}

  isActive(target:string, input:string) {
    const accelerator = this.bindings.get(target)
    const parsed = parseShortcut(input)
    return accelerator !== undefined && 'accelerator' in parsed && parsed.accelerator === accelerator &&
      this.native.isRegistered(accelerator)
  }

  issue(target:string,input:string): AppErrorCode | undefined {
    if (this.isActive(target,input)) return undefined
    if (!this.enabled) return 'HOTKEY_UNAVAILABLE'
    const parsed = parseShortcut(input)
    if ('error' in parsed) return parsed.error
    if ([...this.bindings].some(([other,value]) => other !== target && value === parsed.accelerator)) return 'HOTKEY_DUPLICATE'
    return 'HOTKEY_CONFLICT'
  }

  private register(target:string, accelerator:string) {
    let registered = false
    try {
      registered = this.native.register(accelerator,() => {
        if (this.bindings.get(target) === accelerator) this.dispatch(target, accelerator)
      })
    } catch { /* Electron can reject an accelerator synchronously. */ }
    if (!registered) throw new AppFailure('HOTKEY_CONFLICT')
  }

  commit<T>(updates: ReadonlyMap<string,string>, configured: ReadonlyMap<string,string>, save: () => T) {
    if (updates.size && !this.enabled) throw new AppFailure('HOTKEY_UNAVAILABLE')
    const desired = new Map(configured)
    for (const [target, input] of updates) desired.set(target, normalizeShortcut(input))
    const pending = new Map<string,string>()
    let result:T
    try {
      for (const [target] of updates) {
        const accelerator = desired.get(target)!
        for (const [other,input] of desired) {
          const parsed = parseShortcut(input)
          if (other !== target && 'accelerator' in parsed && parsed.accelerator === accelerator) {
            throw new AppFailure('HOTKEY_DUPLICATE')
          }
        }
        if (this.isActive(target, accelerator)) continue
        if ([...this.bindings].some(([other,value]) => other !== target && value === accelerator)) {
          throw new AppFailure('HOTKEY_DUPLICATE')
        }
        this.register(target, accelerator)
        pending.set(target, accelerator)
      }
      result = save()
    } catch (error) {
      for (const value of pending.values()) this.native.unregister(value)
      throw error
    }
    for (const [target,accelerator] of pending) {
      const previous = this.bindings.get(target)
      this.bindings.set(target, accelerator)
      if (previous && previous !== accelerator) this.native.unregister(previous)
    }
    return result
  }

  refresh(wanted: ReadonlyMap<string,string>) {
    if (!this.enabled) return
    for (const [target,accelerator] of this.bindings) {
      const next = parseShortcut(wanted.get(target) ?? '')
      if ('accelerator' in next && next.accelerator === accelerator) continue
      this.native.unregister(accelerator)
      this.bindings.delete(target)
    }
    for (const [target,input] of wanted) {
      if (this.isActive(target, input)) continue
      try {
        const accelerator = normalizeShortcut(input)
        this.register(target, accelerator)
        this.bindings.set(target, accelerator)
      } catch { /* Persisted configuration stays visible with inactive status. */ }
    }
  }
}

interface BindingRow {
  id: string
  action_id: string
  accelerator: string
  name: string | null
}

export class ExtraShortcuts {
  constructor(private db: Sqlite, private registry: ShortcutRegistry,
    private builtins: () => ReadonlyMap<string,string>) {}

  private rows() {
    return this.db.prepare(`SELECT s.id,s.action_id,s.accelerator,c.name
      FROM shortcut_bindings s LEFT JOIN library_categories c ON c.id=s.target_category_id
      WHERE s.enabled=1 AND (s.scope='function' OR (c.id IS NOT NULL AND c.deleted_at IS NULL))
      ORDER BY s.action_id`).all() as BindingRow[]
  }

  configured() {
    return new Map([...this.builtins(), ...this.rows().map(row => [row.action_id,row.accelerator] as const)])
  }

  refresh() {
    this.registry.refresh(this.configured())
  }

  list(): ExtraShortcut[] {
    return this.rows().map(row => {
      const parsed = parseShortcut(row.accelerator)
      const issue = this.registry.issue(row.action_id,row.accelerator)
      return {id:row.id,target:row.action_id,category:row.name,
        accelerator:'accelerator' in parsed ? parsed.accelerator : row.accelerator,registered:issue === undefined,issue}
    })
  }

  set(target:ShortcutTarget, input:string) {
    const value = normalizeShortcut(input)
    const categoryId = target.startsWith('category:') ? target.slice('category:'.length) : null
    if (categoryId && !this.db.prepare('SELECT 1 FROM library_categories WHERE id=? AND deleted_at IS NULL').get(categoryId)) {
      throw new AppFailure('CATEGORY_NOT_FOUND')
    }
    this.registry.commit(new Map([[target,value]]), this.configured(), () => {
      this.db.prepare(`INSERT INTO shortcut_bindings
        (id,action_id,accelerator,scope,target_category_id,enabled,last_registration_status,updated_at)
        VALUES (?,?,?,?,?,1,'unknown',?)
        ON CONFLICT(action_id) DO UPDATE SET accelerator=excluded.accelerator,enabled=1,updated_at=excluded.updated_at`)
        .run(randomUUID(),target,value,categoryId ? 'category' : 'function',categoryId,new Date().toISOString())
    })
  }

  remove(id:string) {
    this.db.prepare('DELETE FROM shortcut_bindings WHERE id=?').run(id)
    this.refresh()
  }
}
