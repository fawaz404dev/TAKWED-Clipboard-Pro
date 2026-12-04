# 22 — Error Handling and Recovery

## Error principles
- Preserve user data first.
- Explain what happened in plain language.
- Offer a safe next action or retry where possible.
- Never show raw stack traces to normal users.
- Log only redacted diagnostic metadata.
- Do not silently discard clipboard content or screenshots when persistence/export fails.

## Error taxonomy
| Code family | Examples | Recovery |
|---|---|---|
| `CLIP-*` | clipboard unavailable, unsupported type, payload too large | Retry/skip with explanation; listener stays active |
| `DB-*` | database locked, corruption, migration failure, disk full | readonly/recovery mode, backup/repair workflow |
| `LIB-*` | category conflict, invalid move, stale item | Refresh and resolve conflict |
| `VAULT-*` | wrong PIN, locked, expired, key unavailable | retry with throttling; reset warning only when user requests |
| `BACKUP-*` | wrong passphrase, corrupt archive, unsupported version | no partial restore; preserve current profile |
| `CAP-*` | capture unavailable, permission/security restriction | retry or show OS limitation |
| `EDIT-*` | render/export error, font missing | keep session in memory, retry and allow Save As fallback |
| `SAVE-*` | permission denied, path missing, disk full | choose another folder, create directory or free space |
| `UPLOAD-*` | offline, quota, 4xx/5xx, timeout, invalid response | retry with backoff, preserve local screenshot |
| `HOTKEY-*` | conflict, reserved key, hook unavailable | choose alternate shortcut; show registration status |
| `UPDATE-*` | network, signature/hash mismatch, install failure | keep current version, show details |

## Database recovery
- On startup, detect incomplete transactions and run SQLite integrity checks where appropriate.
- If DB is corrupt, never overwrite it automatically. Create a copy for diagnostics, attempt SQLite recovery only on a copy, and present Restore Backup as the safest path.
- If migration fails, preserve original DB and stop writes.
- Keep last-known-good schema and migration checksums.

## Restore recovery
Use staging DB/profile and atomic swap. If restore crashes, startup checks a restore journal and returns to original profile unless the new profile passed validation and commit marker was written.

## Native hook recovery
- Hook initialization failure does not crash app.
- Retry once after a controlled delay.
- Show degraded status in Settings and tray.
- Fallback shortcut remains available.
- On app shutdown, always unhook and release native resources.

## Screenshot recovery
- If upload fails, keep editor session and flattened local bytes.
- If Save As fails, do not close editor.
- If Print fails, show printer/system error and preserve screenshot.
- If editor renderer crashes, attempt session recovery from a temporary local session snapshot only if it can be done without storing sensitive data unexpectedly.

## Diagnostics
A diagnostics export may include app version, Electron/Chromium/Node versions, Windows version/build, architecture, native hook status, DB schema version, disk free space, redacted error codes and recent timestamps. It must not include clipboard contents, image pixels, password fields, PINs, backup passphrases, upload delete keys or full user paths by default.
