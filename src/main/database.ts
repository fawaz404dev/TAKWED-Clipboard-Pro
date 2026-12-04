import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

const migrations = sqliteTable('schema_migrations', {
  id: text().primaryKey(),
  checksum: text().notNull(),
  appliedAt: text('applied_at').notNull(),
})

export type Sqlite = Database.Database

export function openDatabase(filename: string, migrationPath: string): Sqlite {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true })
  const db = new Database(filename, { timeout: 500 })
  try {
    db.pragma('foreign_keys = ON')
    db.pragma('journal_mode = WAL')
    db.pragma('synchronous = NORMAL')
    const rawBaseline = readFileSync(migrationPath, 'utf8')
    const baseline = rawBaseline.replace(/\r\n/g,'\n')
    const checksum = createHash('sha256').update(baseline).digest('hex')
    db.transaction(() => {
      const orm = drizzle(db)
      db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL)')
      const ledger = orm.select().from(migrations).all()
      const initial = ledger.find(entry => entry.id === '001-baseline')
      const legacyChecksum = createHash('sha256').update(baseline.replace(/\n/g,'\r\n')).digest('hex')
      if (ledger.some(entry => entry.id !== '001-baseline') ||
          (initial && initial.checksum !== checksum && initial.checksum !== legacyChecksum)) {
        throw new Error('Unsupported database migration')
      }
      if (initial) return
      db.exec(baseline.replace(/^PRAGMA .*;\r?\n/gm, ''))
      orm.insert(migrations).values({ id: '001-baseline', checksum, appliedAt: new Date().toISOString() }).run()
    })()
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
