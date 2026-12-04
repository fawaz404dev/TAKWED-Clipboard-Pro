# 24 — Test Strategy

## Test layers
### Unit tests (Vitest)
- Fingerprint generation and consecutive duplicate rules.
- History expiry calculations and retention presets.
- Category tree cycle prevention and deep-copy behavior.
- URL parsing and content-type classification.
- Settings schema validation.
- Password session expiry from PIN entry time.
- Backup manifest and migration version parsing.
- File naming collision behavior.
- RTL logical placement helpers and locale formatting.

### Integration tests
- SQLite repositories, migrations, FTS indexing and blob reference counting.
- Clipboard service with mocked native notifications and real Electron main-process format reads where feasible.
- Backup snapshot/encrypt/decrypt/restore on temporary directories.
- Upload provider adapter with mocked HTTP responses and contract tests.
- Shortcut registration/conflict handling.

### Electron E2E (Playwright)
- First-run wizard.
- Dashboard navigation.
- Clipboard history search/filter/paste/save/delete.
- Category create/move/duplicate/delete/restore.
- Quick Paste keyboard navigation.
- PIN setup/unlock/expiry/lock.
- Backup create/validate/restore.
- Screenshot overlay and editor interactions.
- Copy/Save As/Print/Upload flows.
- Live language/theme switching.

### Native Windows tests
- `AddClipboardFormatListener` event delivery.
- Rapid copy and clipboard contention.
- Win+V hook exact-chord interception and non-interference with other keys.
- `SetForegroundWindow` and SendInput behavior under normal and restricted contexts.
- Custom titlebar dragging, resize, maximize, Snap Layout and RTL/LTR placement.
- DPI scaling and capture coordinates.
- App startup/shutdown and hook cleanup.

## Localization matrix
Run critical screens in en-US/LTR and ar-EG/RTL. Test mixed-script strings, URLs, email, code, dates, counts and keyboard notation. Verify titlebar controls physically move.

## Theme matrix
Run Light, Dark and System. Test all semantic statuses and selected/hover/focus/disabled states.

## Accessibility matrix
Keyboard-only, focus order, visible focus, screen-reader labels, high contrast/contrast checks and reduced motion.

## Reliability matrix
Database full/locked/corrupt, interrupted backup, wrong backup passphrase, missing blob, provider timeout/quota/5xx, no internet, native hook unavailable, screenshot capture denied, printer unavailable, Save As permission denied and app restart mid-operation.

## CI gates
- Formatting/lint.
- TypeScript strict check.
- Unit and integration tests.
- Renderer build.
- Windows native addon build.
- Windows E2E where possible.
- Dependency/license scan.
- Installer packaging smoke test.
- Artifact checksum generation.

## Manual QA evidence
Every release candidate must include a QA report with OS build, machine spec, app version, test IDs, pass/fail, screenshots where useful and known limitations. Never report a native feature as verified based only on mocked tests.
