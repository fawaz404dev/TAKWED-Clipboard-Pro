import { safeStorage } from 'electron'
import { createCipheriv, createDecipheriv, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'

import type { Sqlite } from './database'
import { AppFailure } from './failure'
import type { CredentialSummary, VaultState } from '../shared/model'

const derive = (pin: string, salt: Buffer, length: number) => new Promise<Buffer>((resolve,reject) => {
  scrypt(pin,salt,length,(error,value) => error ? reject(error) : resolve(value))
})
const duration = 30 * 60_000
interface VaultMetadata {
  local_wrapped_vault_key: Buffer
  pin_verifier: Buffer
  pin_kdf_salt: Buffer
}
interface SecretRow {
  password_ciphertext: Buffer
  password_nonce: Buffer
  username: string | null
  id: string
}

export async function wrapLocal(value: Buffer) {
  if (!await safeStorage.isAsyncEncryptionAvailable()) throw new AppFailure('VAULT_KEY_UNAVAILABLE')
  return safeStorage.encryptStringAsync(value.toString('base64'))
}

export async function unwrapLocal(value: Buffer) {
  if (!await safeStorage.isAsyncEncryptionAvailable()) throw new AppFailure('VAULT_KEY_UNAVAILABLE')
  const result = await safeStorage.decryptStringAsync(value)
  return Buffer.from(result.result, 'base64')
}

export function sealSecret(key: Buffer, id: string, password: Uint8Array) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(Buffer.from(id))
  const encrypted = Buffer.concat([cipher.update(password), cipher.final(), cipher.getAuthTag()])
  return { nonce, encrypted }
}

export function openSecret(key: Buffer, row: SecretRow) {
  const cipher = createDecipheriv('aes-256-gcm', key, row.password_nonce)
  cipher.setAAD(Buffer.from(row.id))
  cipher.setAuthTag(row.password_ciphertext.subarray(-16))
  const first = cipher.update(row.password_ciphertext.subarray(0, -16))
  try {
    return Buffer.concat([first, cipher.final()])
  } finally {
    first.fill(0)
  }
}

export async function vaultMetadata(pin: string, key: Buffer) {
  const salt = randomBytes(16)
  const verifier = await derive(pin, salt, 32)
  try {
    return { salt, verifier, local: await wrapLocal(key) }
  } catch (error) {
    verifier.fill(0)
    throw error
  }
}

export function writeVaultMetadata(db: Sqlite, metadata: Awaited<ReturnType<typeof vaultMetadata>>) {
  const now = new Date().toISOString()
  db.prepare(`INSERT OR REPLACE INTO password_vault_meta
    (id,key_version,local_wrapped_vault_key,pin_verifier,pin_kdf_salt,pin_kdf_params_json,created_at,updated_at)
    VALUES (1,1,?,?,?,'{"algorithm":"scrypt","N":16384,"r":8,"p":1}',?,?)`)
    .run(metadata.local, metadata.verifier, metadata.salt, now, now)
}

export class Vault {
  private key: Buffer | null = null
  private expiresAt: number | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private failed = 0
  private delayUntil = 0
  private busy = false
  private generation = 0
  private revealRequest: AbortController | undefined

  constructor(private db: Sqlite, private changed: () => void) {}

  private metadata() {
    return this.db.prepare(`SELECT local_wrapped_vault_key,pin_verifier,pin_kdf_salt
      FROM password_vault_meta WHERE id=1`).get() as VaultMetadata | undefined
  }

  state(): VaultState {
    if (this.expiresAt && Date.now() >= this.expiresAt) this.lock()
    return { configured: !!this.metadata(), expiresAt: this.expiresAt }
  }

  private beginSession(key: Buffer, since: number) {
    this.lock()
    this.key = key
    this.expiresAt = since + duration
    this.timer = setTimeout(() => this.lock(), Math.max(0, this.expiresAt - Date.now()))
    this.changed()
    return this.state()
  }

  async setup(pin: string, confirmation: string) {
    if (this.busy || this.metadata() || pin !== confirmation) throw new AppFailure('PIN_INVALID')
    this.busy = true
    const key = randomBytes(32)
    const generation = this.generation
    const started = Date.now()
    let accepted = false
    try {
      const metadata = await vaultMetadata(pin, key)
      try {
        if (generation !== this.generation) throw new AppFailure('VAULT_LOCKED')
        writeVaultMetadata(this.db, metadata)
        accepted = true
        return this.beginSession(key, started)
      } finally {
        metadata.verifier.fill(0)
      }
    } finally {
      this.busy = false
      if (!accepted) key.fill(0)
    }
  }

  async unlock(pin: string, guard?: () => void) {
    const started = Date.now()
    if (this.busy || started < this.delayUntil) throw new AppFailure('PIN_INVALID', true)
    const metadata = this.metadata()
    if (!metadata) throw new AppFailure('PIN_RESET_REQUIRED')
    this.busy = true
    const generation = this.generation
    try {
      await this.verifyPin(pin,metadata)
      const key = await unwrapLocal(metadata.local_wrapped_vault_key)
      try {
        if (generation !== this.generation) throw new AppFailure('VAULT_LOCKED')
        guard?.()
      } catch (error) {
        key.fill(0)
        throw error
      }
      return this.beginSession(key, started)
    } finally {
      this.busy = false
    }
  }

  lock() {
    this.generation++
    this.hideReveal()
    if (this.timer) clearTimeout(this.timer)
    this.timer = undefined
    if (!this.key) return
    this.key.fill(0)
    this.key = null
    this.expiresAt = null
    this.changed()
  }

  async changePin(current:string, next:string, confirmation:string) {
    if (this.busy || Date.now() < this.delayUntil || next !== confirmation) throw new AppFailure('PIN_INVALID')
    const saved = this.metadata()
    if (!saved) throw new AppFailure('PIN_RESET_REQUIRED')
    const generation = this.generation
    this.busy = true
    let key:Buffer | undefined
    try {
      await this.verifyPin(current,saved)
      key = await unwrapLocal(saved.local_wrapped_vault_key)
      const metadata = await vaultMetadata(next,key)
      try {
        this.state()
        if (generation !== this.generation) throw new AppFailure('VAULT_LOCKED')
        this.db.transaction(() => writeVaultMetadata(this.db,metadata))()
        this.lock()
      } finally {
        metadata.verifier.fill(0)
      }
    } finally {
      this.busy = false
      key?.fill(0)
    }
  }

  private async verifyPin(pin:string,metadata:VaultMetadata) {
    const verifier = await derive(pin,metadata.pin_kdf_salt,32)
    let valid:boolean
    try {
      valid = verifier.length === metadata.pin_verifier.length && timingSafeEqual(verifier,metadata.pin_verifier)
    } finally {
      verifier.fill(0)
    }
    if (!valid) {
      this.failed++
      this.delayUntil = Date.now() + Math.min(30_000,500 * 2 ** Math.min(6,this.failed-1))
      throw new AppFailure('PIN_INVALID',true)
    }
    this.failed = 0
    this.delayUntil = 0
  }

  sessionKey() {
    this.state()
    if (!this.key) throw new AppFailure('VAULT_LOCKED')
    return this.key
  }

  authorize() {
    this.sessionKey()
    const generation = this.generation
    return () => {
      this.sessionKey()
      if (this.generation !== generation) throw new AppFailure('VAULT_LOCKED')
    }
  }

  list(): CredentialSummary[] {
    return this.db.prepare(`SELECT id,title,username FROM library_items
      WHERE item_type='credential' AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 500`).all() as CredentialSummary[]
  }

  create(title: string, username: string, password: string) {
    const key = this.sessionKey()
    const id = randomUUID()
    const plain = Buffer.from(password)
    try {
      const { nonce, encrypted } = sealSecret(key, id, plain)
      const now = new Date().toISOString()
      this.db.prepare(`INSERT INTO library_items
        (id,item_type,title,username,password_ciphertext,password_nonce,password_key_version,created_at,updated_at)
        VALUES (?,'credential',?,?,?,?,1,?,?)`).run(id, title, username || null, encrypted, nonce, now, now)
      this.changed()
    } finally {
      plain.fill(0)
    }
  }

  edit(id:string,title:string,username:string,password?:string) {
    const key = this.sessionKey()
    const stamp = new Date().toISOString()
    const plain = password === undefined ? null : Buffer.from(password)
    try {
      const saved = plain
        ? (() => {
          const {encrypted,nonce} = sealSecret(key,id,plain)
          return this.db.prepare(`UPDATE library_items SET title=?,username=?,password_ciphertext=?,
            password_nonce=?,updated_at=? WHERE id=? AND item_type='credential' AND deleted_at IS NULL`)
            .run(title,username || null,encrypted,nonce,stamp,id)
        })()
        : this.db.prepare(`UPDATE library_items SET title=?,username=?,updated_at=?
          WHERE id=? AND item_type='credential' AND deleted_at IS NULL`).run(title,username || null,stamp,id)
      if (!saved.changes) throw new AppFailure('ITEM_NOT_FOUND')
      this.changed()
    } finally {
      plain?.fill(0)
    }
  }

  async reveal(id:string, show:(text:string, signal:AbortSignal, durationMs:number) => Promise<void>) {
    const remaining = Math.max(1,(this.state().expiresAt ?? Date.now()) - Date.now())
    const duration = Math.min(12_000,remaining)
    this.revealRequest?.abort()
    const request = new AbortController()
    this.revealRequest = request
    try {
      await this.copy(id,'password',value => show(value,
        AbortSignal.any([request.signal,AbortSignal.timeout(duration)]),duration))
    } finally {
      if (this.revealRequest === request) this.revealRequest = undefined
    }
  }

  hideReveal() {
    this.revealRequest?.abort()
  }

  async copy<T>(id: string, field: 'username' | 'password', write: (value: string) => Promise<T>): Promise<T> {
    const key = field === 'password' ? this.sessionKey() : null
    const row = this.db.prepare(`SELECT id,username,password_ciphertext,password_nonce FROM library_items
      WHERE item_type='credential' AND deleted_at IS NULL AND id=?`).get(id) as SecretRow | undefined
    if (!row) throw new AppFailure('ITEM_NOT_FOUND')
    if (!key) {
      if (!row.username?.trim()) throw new AppFailure('CLIPBOARD_UNSUPPORTED')
      return write(row.username)
    }
    let plain:Buffer
    try {
      plain = openSecret(key,row)
    } catch {
      throw new AppFailure('CREDENTIAL_UNREADABLE')
    }
    try {
      return await write(plain.toString('utf8'))
    } finally {
      plain.fill(0)
    }
  }

  delete(id: string) {
    this.sessionKey()
    const result = this.db.prepare("DELETE FROM library_items WHERE item_type='credential' AND id=?").run(id)
    if (!result.changes) throw new AppFailure('ITEM_NOT_FOUND')
    this.changed()
  }

  reset() {
    this.lock()
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM library_items WHERE item_type='credential'").run()
      this.db.prepare('DELETE FROM password_vault_meta').run()
    })()
    this.failed = 0
    this.delayUntil = 0
    this.changed()
  }
}

