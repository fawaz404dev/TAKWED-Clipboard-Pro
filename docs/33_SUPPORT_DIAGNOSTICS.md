# 33 — Support, Diagnostics and Troubleshooting

## Support surfaces
- Help & Troubleshooting screen with searchable topics.
- About screen with website, email and GitHub links.
- Diagnostics Center with health checks.
- Redacted diagnostics export.

## Diagnostics checks
- App version and Electron/Chromium/Node versions.
- Windows version/build and architecture.
- Native clipboard listener registration state.
- Win+V hook status and fallback shortcut status.
- Database open/integrity/migration state.
- Disk free space and storage size.
- Blob reference consistency.
- Backup last validation status.
- Upload provider connectivity test (manual only).
- Update source connectivity (manual or user-configured).

## Privacy-safe report
The export must omit clipboard payloads, text previews, image pixels, passwords, PINs, backup passphrases, delete keys, user-entered content, full home-directory paths and account secrets. Use redacted placeholders and error codes. Show the report preview before saving.

## Troubleshooting topics
- Win+V still opens Windows Clipboard History.
- Quick Paste opens but paste does not reach target app.
- Clipboard capture paused or unavailable.
- A copied file/folder is not saved (expected behavior).
- Password vault asks for PIN again.
- Forgotten PIN and destructive reset.
- Backup cannot be opened or passphrase is wrong.
- Restore reports a missing blob or version mismatch.
- Screenshot click captures full display; drag captures region.
- Upload failed, provider quota reached or link unavailable.
- Quick Save folder permission denied.
- Arabic layout or font rendering issue.
- App update failed or installer unsigned warning.

## Support process
A user can send a redacted diagnostics report to info@takwed.net. The app must not send it automatically. The user chooses what to attach.
