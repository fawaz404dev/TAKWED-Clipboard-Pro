import { isAbsolute } from 'node:path'
import { type Preferences, preferences } from '../shared/model'
import { initialCapture, initialEditor } from '../shared/defaults'
import type { Sqlite } from './database'
import { parseShortcut } from '../shared/shortcut'

export function readExportFolder(db:Sqlite) {
  const row = db.prepare("SELECT value_json FROM app_settings WHERE key='quick-save-folder'").get() as {value_json:string} | undefined
  if (!row) return null
  try {
    const path:unknown = JSON.parse(row.value_json)
    return typeof path === 'string' && isAbsolute(path) ? path : null
  } catch {
    return null
  }
}

export class Settings {
  private current: Preferences
  private defaults: Preferences

  constructor(private db: Sqlite, languages: string[]) {
    const row = db.prepare("SELECT value_json FROM app_settings WHERE key = 'desktop'").get() as
      { value_json: string } | undefined
    this.defaults = {
      locale: languages[0]?.toLowerCase().startsWith('ar') ? 'ar-EG' : 'en-US',
      theme: 'system',
      paused: false,
      startup: false,
      onboarded: false,
      closeBehavior: 'tray',
      reducedMotion: false,
      compact: false,
      historyDays: 30,
      recycleDays: 30,
      maskPreviews: true,
      excludedApps: [],
      pasteShortcut: 'Control+Shift+Space',
      replaceWinV: false,
      replacePrintScreen: false,
      captureShortcut: 'Control+Alt+Shift+S',
      quickSave: false,
      exportFormat: 'png',
      exportQuality: 92,
      exportPrefix: 'TAKWED',
      editorDefaults: initialEditor,
      captureDefaults: initialCapture,
      systemNotifications: true,
      toastDuration: 6,
      uploadEnabled: true,
    }
    this.current = row ? this.parseStored(row.value_json) : this.defaults
  }

  get() {
    return this.current
  }

  baseline() {
    return this.defaults
  }

  parseStored(value:string) {
    const saved = preferences.parse({...this.defaults,...JSON.parse(value),closeBehavior:'tray'})
    for (const key of ['pasteShortcut','captureShortcut'] as const) {
      const parsed = parseShortcut(saved[key])
      if ('accelerator' in parsed) saved[key] = parsed.accelerator
    }
    return saved
  }

  update(patch: Partial<Preferences>, beforeCommit?: (next:Preferences) => void) {
    const next = preferences.parse({ ...this.current, ...patch })
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO app_settings (key, value_json, updated_at) VALUES ('desktop', ?, ?)
        ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`)
        .run(JSON.stringify(next), new Date().toISOString())
      beforeCommit?.(next)
    })()
    this.current = next
    return next
  }
}
