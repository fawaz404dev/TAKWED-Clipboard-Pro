# 30 — Privacy and Telemetry Policy

## Product policy
TAKWED Clipboard Pro is local-first. The application itself must not include telemetry, analytics, advertising trackers, ad SDKs, crash-upload services or background content transmission.

## Data that remains local
- Clipboard history and payloads.
- Permanent library, categories, favorites and settings.
- Password vault and local key wrappers.
- Backups unless the user moves them using their own storage method.
- Screenshot editor sessions and locally saved screenshots.
- Upload history metadata and provider deletion keys.
- Redacted diagnostic logs.

## Explicit external network operations
- GitHub update metadata/artifact download when user checks or enables update checking.
- BasePic upload only when the user presses Upload.
- Opening website/email/GitHub links after explicit user action.

No other network communication is allowed by default.

## Image upload disclosure
BasePic is an external service. Anyone with the share link can view the uploaded image. The provider's privacy policy describes upload IP, file metadata, delete key, photo metadata and server/visit statistics. Strip metadata locally and warn users not to upload sensitive images. Do not claim that BasePic is anonymous or collects no data.

## Logs
- Local rotating logs only.
- No clipboard content, password, PIN, backup passphrase, image bytes, upload delete key or raw form payload.
- Use stable error codes and correlation IDs.
- Diagnostics export is user-initiated and redacted by default.

## Permission minimization
- No admin privileges for normal use.
- No network listener/server.
- No cloud sync.
- No account creation.
- No unnecessary file-system scans.
- No capture of unrelated keystrokes; the Win+V hook may observe only the exact chord and must not act as a keylogger.

## Data deletion
Provide clear controls to delete history, library items, recycle bin, password vault, upload records and local caches. Explain the difference between deleting local upload history and deleting the remote hosted image.
