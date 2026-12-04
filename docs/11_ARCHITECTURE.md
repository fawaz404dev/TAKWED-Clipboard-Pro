# 11 — Application Architecture

## Process model
### Main process (trusted)
Owns application lifecycle, BrowserWindows, tray, global shortcuts, native addon, SQLite connection, filesystem access, dialogs, printing, safeStorage, backup encryption, upload HTTP requests and update service.

### Preload (minimal bridge)
Exposes a narrow, typed `window.takwed` API through `contextBridge`. It must not expose raw Electron modules, `ipcRenderer`, `fs`, `shell`, native handles or generic arbitrary IPC methods.

### Renderer (untrusted UI boundary)
React screens, design system, local UI state, forms and visualization only. No direct Node access, no database connections, no direct network upload and no privileged filesystem access.

### Native Windows addon
A small C++ Node-API module owns the hidden clipboard listener window, low-level Win+V hook, optional foreground/focus helpers and custom title-bar hit-test integration. It emits narrow events to the main process. It must not act as a general keyboard logger.

## Main module boundaries
- `app-lifecycle`: single-instance lock, startup, tray, shutdown.
- `window-manager`: main window, Quick Paste, capture overlay, editor, dialogs.
- `native-bridge`: typed wrapper over N-API module.
- `clipboard-service`: change notifications, format reading, fingerprinting and capture policy.
- `history-service`: history queries, retention, consecutive duplicate grouping.
- `library-service`: categories, items, copy/move, favorites and ordering.
- `password-vault-service`: key lifecycle, PIN sessions, password encrypt/decrypt.
- `backup-service`: consistent snapshots, archive, encryption, validation and restore.
- `recycle-bin-service`: soft delete, restore and purge.
- `capture-service`: connected display snapshots, native pixel cropping and cross-display composition.
- `image-export-service`: flattening, conversion, metadata stripping, Save As and Print.
- `upload-service`: BasePic adapter, progress, retry, history and remote deletion.
- `settings-service`: schema-validated settings and migrations.
- `shortcut-service`: registration, conflict detection and native Win+V status.
- `update-service`: GitHub Releases checks and user-confirmed update workflow.
- `diagnostics-service`: redacted health checks and local logs.

## Data flow
Clipboard event → native listener → main process format reader → capture policy → fingerprint/deduplication → history repository → SQLite + blob store → renderer query invalidation.

Quick Paste selection → renderer action → typed preload API → main paste orchestrator → OS clipboard write → foreground restore attempt → Ctrl+V injection → success/fallback event.

Screenshot hotkey → capture service → per-display snapshots → overlay selection → editor renderer/Fabric scene → flatten/export → Copy/Save As/Print/Upload.

## Storage layout
Use Electron `app.getPath('userData')` for the app profile. Example:
- `data/app.sqlite`
- `data/blobs/sha256/<prefix>/<hash>`
- `security/vault-key.dpapi`
- `backups/` only if the user selects the app-managed default path
- `logs/` redacted rolling logs
- `cache/` thumbnails and transient files

Never store the full clipboard database in the install directory. Do not assume the user's profile path is English or contains no spaces.

## Database and blobs
SQLite stores metadata, text payloads within size limits, relationships and references. Large images are stored as content-addressed blobs. Use foreign keys, WAL, migrations and atomic writes. Blob garbage collection must run only after reference counts and backup snapshots are safe.

## IPC policy
Every method has a typed request/response contract, Zod validation, sender validation, size limits, permission checks and typed errors. See `docs/20_IPC_CONTRACTS.md` and `contracts/`.

## Window policy
- Main window: custom title bar, resizable, minimum supported dimensions, frameless only if native resize/snap behavior is preserved.
- Quick Paste: lightweight, non-modal utility window, no node integration, focus restoration.
- Capture overlays: one topmost frameless fullscreen window per connected display, coordinated by a single capture session.
- Editor: full workspace window or dedicated view with its own route and save state.
- PIN dialog: secure, no password manager/autofill, no clipboard paste into PIN.

## Failure containment
Native hook failure must not crash the app. Clipboard read failure must not block later notifications. Database failure must switch to recovery/readonly state where safe. Upload failure must not lose local screenshot. Backup failure must leave original database untouched. Restore failure must roll back.

## Reliability follow-up, December 2026

Main and preload retain their existing trust boundaries. A short-lived Node worker handles Argon2id and compacts the detached SQLite snapshot. It receives only the input needed for that operation. The renderer exposes user-driven retry if a component fails, while Electron recovers a crashed visible workspace under a bounded policy. [Recovery architecture](ERROR_HANDLING_AND_RECOVERY_ARCHITECTURE.md)
