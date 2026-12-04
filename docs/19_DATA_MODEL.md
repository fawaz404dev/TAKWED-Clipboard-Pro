# 19 — Data Model and SQLite Schema

## Storage strategy
SQLite is the metadata source of truth. Large image payloads are stored as content-addressed files under the app data directory; the database stores hashes and references. Use foreign keys, WAL, migrations, indexes and transaction boundaries. Never expose database access to the renderer.

## Core entities
- `app_settings`: typed JSON setting values and updated timestamp.
- `clipboard_history`: captured history records, content type, safe preview, source metadata, first/last copied time, consecutive count, fingerprint, expiry and blob reference.
- `library_categories`: nested category tree with parent ID, name, icon, color, order and soft-delete timestamp.
- `library_items`: saved independent items with type, category, title, text/rich payload, URL, username, encrypted password payload, blob reference, favorite/pinned/order fields and soft-delete timestamp.
- `blobs`: content hash, relative path, MIME, size, dimensions, ref count and created time.
- `recycle_bin`: entity type/ID, original parent, serialized restore metadata, deleted and expiry timestamps.
- `password_vault_meta`: vault key version, salt/KDF metadata, local DPAPI-wrapped key and verifier metadata; never store the PIN.
- `upload_history`: provider, remote ID, page/direct URLs, encrypted delete key, local thumbnail blob, file metadata and upload time.
- `backup_history`: path, timestamp, size, checksum, format version, includes-passwords flag and validation status.
- `shortcut_bindings`: action ID, accelerator, scope, enabled state and registration result.
- `activity_events`: non-sensitive action metadata only; never content or secrets.
- `schema_migrations`: migration ID, checksum and applied time.

## Search tables
Use FTS5 for non-secret content only. Separate history and library search indexes. Do not index password values, encrypted payloads or delete keys. Category names and safe item titles can be indexed.

## Data integrity
- Use UUIDs for persistent IDs.
- Foreign keys with explicit delete policy.
- Soft delete for library items/categories until Recycle Bin purge.
- History expiry is hard purge.
- Blob ref count is updated transactionally; garbage collection runs only after a safety scan.
- Store UTC timestamps as ISO 8601 or integer epoch consistently; render localized time in UI.
- Store locale/theme and user preferences in typed settings, validate with Zod.

## Migration policy
Every schema change receives a migration file and migration test. Backup manifest records schema version. Restore supports supported older schemas through migrations; refuse unsafe downgrade from a newer schema.

## Data minimization
Do not store raw OS clipboard formats beyond the allowlist. Do not store application window titles if they may contain sensitive content unless necessary; if stored, provide a setting to disable and ensure logs remain redacted.
