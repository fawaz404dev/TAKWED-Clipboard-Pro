# 16 — Backup and Restore

## Backup scope
Default full backup includes:
- Clipboard history records and supported content payloads.
- Permanent categories/subcategories and all library items.
- Image blobs and thumbnails required by user data.
- Favorites, pinned flags, custom ordering and metadata.
- Settings, theme, language, retention, Quick Save path, screenshot tool defaults and shortcuts.
- Password vault ciphertext and key material needed for restore, encrypted inside the backup.
- Upload history metadata, links and encrypted provider delete keys.
- Schema/version manifest and integrity hashes.

Exclude:
- Runtime cache, temporary editor state, renderer cache, update installers, transient logs and crash dumps.
- OS-specific DPAPI wrapper as the only means of recovering a portable backup; restore must rewrap keys on the destination device.

## Backup file format
Use a versioned custom extension such as `.tkwbackup`. Suggested structure:
- Fixed magic header and format version.
- KDF identifier and parameters (Argon2id).
- Random salt.
- Secretstream header/nonce metadata.
- Authenticated encrypted archive stream.
- Encrypted manifest with schema version, item counts and content hashes.

Use libsodium's vetted Argon2id password hashing and XChaCha20-Poly1305 secretstream API. Do not invent cryptography. Use streaming to avoid loading large backups into memory. Use a standard archive format inside the authenticated encryption layer.

## Passphrase
A separate strong backup passphrase is mandatory for backups that include passwords. The passphrase is not the 4/6-digit PIN. It must be confirmed during backup creation and is never stored in plaintext. The user is warned that losing it means the encrypted backup cannot be opened.

## Creation flow
1. Acquire a consistent database snapshot using SQLite backup API or equivalent transaction-safe snapshot.
2. Include referenced blobs and a manifest.
3. Validate all file references and checksums.
4. Compress/package.
5. Encrypt as a stream with authenticated chunks.
6. Write to a temporary file in the destination directory.
7. Flush and atomically rename to final `.tkwbackup`.
8. Re-open and validate header/authentication before reporting success.

## Restore modes
### Replace
- Snapshot current profile for rollback.
- Validate backup version, authentication, manifest and blobs.
- Stop capture and write operations.
- Restore into a staging profile or temporary DB.
- Run migrations and integrity checks.
- Swap the restored profile atomically.
- Restart services and verify UI state.

### Merge
- Preserve current IDs when no collision exists.
- Generate new IDs for conflicting entities.
- Resolve duplicate category names within a parent with a deterministic safe suffix or ask user.
- Merge settings only after preview; default preserve current security settings unless user explicitly selects backup settings.
- Do not overwrite current password vault silently; restore backup vault as a clearly described replacement/merge choice.

## Failure and rollback
- Wrong passphrase: no partial writes; show a clear error.
- Corrupt chunk: abort and keep current profile intact.
- Missing blob: report the missing item and offer cancel or restore-with-missing-assets only if the user explicitly approves.
- Disk full: abort before swap; delete temp files safely.
- Crash during restore: on next launch detect incomplete staging marker and recover previous profile.
- Schema newer than app: refuse destructive downgrade; provide compatibility message.

## Backup retention
Manual backups are never deleted automatically by default. If scheduled backups are enabled, user can configure a retention count and destination. Default scheduled backup is off. The app must never upload backups to BasePic or any cloud service.

## Acceptance evidence
Test cross-device restore on a clean Windows user profile, including passwords, images, categories, settings and Arabic/English text. Verify integrity and ensure failed restore leaves the original profile unchanged.

## Runtime performance and cancellation

The portable v1 format keeps its Argon2id parameters, random salt, authenticated header and XChaCha20-Poly1305 stream. The same libsodium derivation now runs in a cancellable worker. A worker also compacts the closed SQLite snapshot after local-only key material has been removed. An isolated test opens a legacy libsodium archive created with a mixed-script passphrase. During restore, cancellation is observed before the live transaction. A competing image file is accepted only after its SHA-256 matches the archive manifest. [Database audit](DATABASE_PERFORMANCE_AND_INTEGRITY_AUDIT.md)
