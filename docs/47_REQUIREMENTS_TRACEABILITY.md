# 47 — Requirements Traceability Matrix

| Requirement area | Main specification | Screen coverage | Test evidence |
|---|---|---|---|
| Clipboard event capture | `02_FEATURE_SPECIFICATION.md`, `13_CLIPBOARD_ENGINE.md` | SCR-004, SCR-032, WIN-001 | TC-CLIP |
| Consecutive duplicate logic, with the repeat count kept internal (U-014/015) | `13_CLIPBOARD_ENGINE.md`, `DECISION_LOG.md` | SCR-004, WIN-001 | AC-002, TC-CLIP-002/003 plus renderer inspection |
| Permanent library/categories | `14_LIBRARY_AND_SEARCH.md` | SCR-006–011 | TC-LIB |
| Quick Paste | `02_FEATURE_SPECIFICATION.md`, `43_WINDOW_TRAY_POPUP_SPEC.md` | WIN-001 | TC-POP |
| Global shortcuts/Win+V | `12_WINDOWS_NATIVE_INTEGRATION.md` | SCR-020, SCR-034 | TC-HOT + native POC |
| Password vault | `15_PASSWORD_VAULT_SECURITY.md` | SCR-012–014, WIN-004/005 | TC-VAULT |
| Backup/restore | `16_BACKUP_RESTORE.md` | SCR-016–018 | TC-BACKUP |
| Recycle Bin | `02_FEATURE_SPECIFICATION.md`, `36_DATA_RETENTION.md` | SCR-015, SCR-037 | AC-009 |
| Screenshot capture | `17_SCREEN_CAPTURE_EDITOR.md` | WIN-002, SCR-038 | TC-CAP |
| Screenshot editor | `17_SCREEN_CAPTURE_EDITOR.md` | WIN-003, SCR-039 | TC-EDIT |
| Export/Quick Save | `17_SCREEN_CAPTURE_EDITOR.md`, `21_SETTINGS_DEFAULTS.md` | SCR-040 | TC-EXP |
| Image upload | `18_IMAGE_UPLOAD_BASEPIC.md` | SCR-019, SCR-041 | TC-UP |
| RTL/LTR and themes | `09_LOCALIZATION_RTL_LTR.md`, `07_DESIGN_SYSTEM.md` | All screens | TC-I18N + visual matrix |
| Privacy/security | `30_PRIVACY_AND_TELEMETRY.md`, `15_PASSWORD_VAULT_SECURITY.md` | SCR-035, SCR-043 | security tests |
| Performance/reliability | `23_PERFORMANCE_RELIABILITY.md` | All screens | stress and profiling report |
| Releases/open source | `27_GITHUB_RELEASES.md`, `45_OPEN_SOURCE_GOVERNANCE.md` | SCR-024, SCR-026/027 | release checklist |

Codex must expand this matrix with source code paths and test IDs during implementation. Every row must point to concrete evidence before release.

Settings (SCR-020, SCR-028–044, AC-017) has a preference-to-consumer inventory, IPC and persistence mapping, and Windows evidence in the [Settings behavior](21_SETTINGS_DEFAULTS.md).

## Implementation mapping for the developer preview

The entries below extend the requirement families above with concrete source and verification. A passing smoke test covers the scenario it exercises. The QA report tracks remaining scenarios.

| Requirements and screens | Implementation and contracts | Storage | Evidence |
|---|---|---|---|
| AC-001–003, SCR-004/005/032/033, U-013–017 | `native/windows.cc`, `src/main/clipboard.ts`, `src/main/records.ts`, `records:*`, `settings:update` | SQLite history, history FTS, image blobs | Live notification/text/HTML smoke test, guarded app A/A/B/C/A test, and SQLite duplicate, privacy summary and retention tests. No repeat count in history responses. |
| AC-004, SCR-006–011, U-018–019 and U-022 | `src/renderer/records.tsx`, `src/renderer/command.tsx`, `src/main/records.ts`, `library:*` | Independent rows, category parent IDs, library FTS | Unit tests cover subtree copies and cycle rejection. Electron test covers saved items, search, favorites, restart and recycle restore. |
| AC-005/006, SCR-020/034, WIN-001, U-021/022 | `native/windows.cc`, `src/main/shortcuts.ts`, `src/renderer/settings-shortcuts.tsx`, `records:action`, `shortcuts:*` | Function/category bindings in SQLite | Hook lifecycle, Windows registration, external conflicts, recorder confirmation and persistence across restart. Physical Win+V and the foreground paste matrix remain open. |
| AC-007, SCR-012–014/035, WIN-004/005, U-023–026 | `src/main/vault.ts`, `src/renderer/pages.tsx`, `vault:*` | DPAPI wrapper, scrypt PIN verifier and AES-GCM ciphertext | Electron vault and restore test. Timed native reveal keeps plaintext outside the renderer API. Absolute expiry, lock on restart and multi-profile review remain release checks. |
| AC-008, SCR-016–018/036, WIN-009, U-027/028 | `src/main/backup.ts`, `src/main/backup-format.ts`, `backup:*` | Encrypted tar stream, SQLite snapshot and referenced blobs | Authentication and truncation tests. Vault-bearing backup created and restored with a fresh PIN in a test profile. Cross-device restore and interrupted restore matrix are open. |
| AC-009, SCR-015/037, U-020 | `src/main/records.ts`, `src/renderer/pages.tsx`, `trash:*` | Recycle snapshots, soft-deleted independent rows | Tested restore and retention behavior. Bulk restore and complete edge-case coverage remain open. |
| AC-010/011, SCR-038/039, WIN-002/003, U-029–037 | `src/main/capture.ts`, `src/renderer/overlay.tsx`, `src/renderer/editor.tsx`, `src/renderer/editor-annotations.ts`, `capture:*` | Screenshot and objects in session memory | Windows region/full capture at 125% DPI. Editor regressions exercise shape and endpoint controls, annotation tools, six zoom levels, panning, mixed text and history. Other DPI scales remain open. |
| AC-012, SCR-040, U-038–040 | `src/main/capture.ts`, `src/main/media.ts`, `editor:export`, `editor:cancelPrint`, `settings:chooseExportFolder` | Explicit Save As or optional Quick Save folder | Clipboard/Save As/Quick Save and native-resolution output verified. Print preview and print document compared with the flattened image. Physical print and Quick Save collision checks remain open. |
| AC-013, SCR-019/041, U-041/042 | `src/main/uploads.ts`, `src/renderer/editor.tsx`, `editor:uploadLink`, `uploads:*` | Upload metadata, thumbnail and DPAPI-wrapped delete key | Live synthetic BasePic upload, automatic and manual Windows clipboard readback, public page response and deletion. Deterministic network/provider errors and clipboard retry verified. |
| AC-014/015, SCR-001–003/021–032/042–044, WIN-006–008 | `src/main/media.ts`, `src/main/ipc.ts`, `src/main/windows.ts`, `src/renderer/`, `locales/desktop.*.json` | SQLite settings and bounded redacted notices | Electron sandbox and live locale/theme checks, interactive search, storage, notices and support surfaces. Full accessibility, Snap Layout, settings and visual QA matrix remain open. |
| AC-016, SCR-024/026/027, U-001–011/043/044 | `electron-builder.yml`, `.github/workflows/`, `scripts/release-artifacts.mjs` | Release metadata, binary, hashes, SBOM and notices | Unsigned Windows NSIS build. GitHub metadata check and manual release link. Signed update and publish remain gated. |
| AC-017, SCR-028–034 | `src/renderer/settings*.tsx`, `src/main/settings.ts`, `settings:*`, `shortcuts:*` | SQLite preferences, dedicated Quick Save path and shortcut assignments | Keyboard search, RTL/LTR, retention rollback on SQLite lock, grouped preference persistence and native shortcut verification. [Settings behavior](21_SETTINGS_DEFAULTS.md) |
| AC-018, SCR-003–027, WIN-001/006–008 | `src/renderer/ui.tsx`, `record-menu.tsx`, `records.tsx`, `workspace.tsx`, `pages.tsx`, `records:*`, `library:*` | Existing profile data and stable IDs | Route matrix, guarded native clipboard and upload runs, focus and menu tests, long-record and SQLite contention verification. [Acceptance criteria](25_ACCEPTANCE_CRITERIA.md) |
