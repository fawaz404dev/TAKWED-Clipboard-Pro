# 40 — Explicit Product Boundaries

## Included in v1
- Windows desktop app built with Electron.
- Clipboard capture for text, links, code/text snippets, images, usernames and manually saved password entries.
- Persistent local history and permanent library.
- Nested categories, independent copies, search, favorites, pinning and bulk actions.
- Quick Paste popup and custom function/category hotkeys.
- Win+V replacement attempt through native hook, gated by proof of concept.
- PIN-protected password vault.
- Encrypted portable backup/restore including password data.
- Recycle Bin.
- Full-screen capture of any connected display and region selection within or across displays.
- Rich annotation editor and export.
- One initial image upload provider (BasePic) subject to release verification.
- Full settings, localization, themes, help, diagnostics and update center.

## Explicitly excluded
- Clipboard files, folders, ZIPs and arbitrary file payloads.
- OCR.
- Automatic blur or automatic sensitive-data redaction.
- Independent window capture.
- Cloud synchronization or online account system.
- Telemetry, ads, paid tiers and subscriptions.
- Per-item hotkeys.
- Windows-wide font enumeration; only the selected bundled fonts are available in screenshot text tool.
- A circular app icon concept.

## Important distinction
The app may upload a screenshot only when the user explicitly chooses Upload. This is not cloud sync and must not evolve into automatic backup/synchronization. Backups remain user-controlled local files.
