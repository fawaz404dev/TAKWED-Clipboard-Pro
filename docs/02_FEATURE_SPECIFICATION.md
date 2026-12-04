# 02 — Complete Feature Specification

This document is the functional source of truth. Every module must be implemented with the states, edge cases and tests described here.

## A. Clipboard monitoring and history
### A1. Event-driven capture
- Register a hidden Windows message-only window with `AddClipboardFormatListener`.
- Receive `WM_CLIPBOARDUPDATE`; debounce bursts and read clipboard once the writer has completed publishing formats.
- Read data in the Electron main process. Do not read from React or expose a generic clipboard API to the renderer.
- Handle clipboard contention: bounded retries with jitter, then record a non-sensitive diagnostic event and continue listening.
- Record the clipboard sequence number/fingerprint to suppress duplicate notifications and app-originated writes.
- Exclude content written by TAKWED itself when the operation is a paste/export action, unless the user explicitly copies something new.

### A2. Supported data
- Plain text, rich text/HTML/RTF when available, URLs/bookmarks, images and user-classified code snippets.
- Username fields and password entries are first-class library types; arbitrary copied text cannot be reliably identified as a password. Provide privacy controls and never claim heuristic classification is perfect.
- Ignore file paths, `CF_HDROP`, `text/uri-list` file payloads, folders, archives and file-manager copy operations.
- For mixed clipboard payloads, prefer a safe supported representation and preserve plain-text fallback.

### A3. History records
Each record has a stable ID, type, safe preview, content payload or blob reference, source app metadata if available, first/last copied timestamps, consecutive copy count, content fingerprint, created time and expiry time.
- New distinct content: insert at top.
- Same content copied immediately again: update the current top record and increment count.
- Same content copied after any different clipboard item: insert a new record at top; keep the old record in its original chronological position.
- Do not globally merge non-consecutive duplicates.
- A user can manually delete a record, multiple records or all history.
- History expiry is configurable; default is 30 days. Supported presets: 3, 10, 15, 30 and 100 days plus custom days.
- Expired history records are purged, not moved to Recycle Bin. Permanent library entries are unaffected.

### A4. History UX
- Search text and link URLs; filter by content type, source application and date range.
- Preview images, rich text and code safely.
- Copy, paste, save to library, edit text before paste, paste as plain text, pin/favorite where supported, delete and bulk delete.
- Password vault values are never searchable or previewed in plaintext. A normal clipboard text item that happens to contain a password is not magically protected; explain this limitation and provide pause-capture and excluded-app controls.

## B. Permanent content library
### B1. Category tree
- Unlimited nested categories and subcategories.
- Category properties: name, optional description, icon, color, sort order, parent ID, timestamps and deletion state.
- Create, rename, recolor, change icon, reorder, move, duplicate and delete categories.
- Deleting a category offers an explicit choice: move its contents to a selected destination or delete its contents into Recycle Bin. Never silently orphan content.

### B2. Library items
- Supported item types: text, link, code, image, username, credential/password.
- Manual creation is supported; users do not need to copy first.
- Item properties: title, content, type, category, tags only if implemented as a user-visible searchable enhancement, icon/color where useful, favorite/pinned state, sort order, timestamps.
- Edit, duplicate, copy to another category, move, delete, bulk-select, favorite and pin.
- Duplicating an item or category creates independent IDs and independent editable records. Blob files may be physically deduplicated by content hash without creating shared mutable records.
- Drag/drop must show a clear destination preview and reject invalid moves such as moving a category into itself or its descendant.

### B3. Favorites and pinned items
- Favorites are a cross-category view of user-selected library items.
- Pinned items remain at the top of the relevant list but do not override the user's manual order for all other items.
- Removing a favorite does not delete the item.

## C. Quick Paste popup
- Default target shortcut: Win+V, with native-hook feasibility gate. A user-configurable fallback shortcut is mandatory.
- Popup opens quickly, remains keyboard-first and does not steal focus permanently from the target application.
- Sections/tabs: Recent History, Library, Favorites, Categories, Search.
- Item rows show type icon, safe preview, and source/time metadata. The consecutive-copy count is internal.
- Keyboard navigation: arrows, Tab/Shift+Tab, Enter, Escape, search focus, category back navigation and action shortcuts.
- Normal paste sequence: snapshot foreground window → open popup → select item → write item to OS clipboard → close popup → attempt foreground restore → send Ctrl+V → report success or fallback.
- Quick Edit modifies a temporary paste payload, not the stored original.
- Paste as Plain Text strips formatting but preserves text and line breaks.
- Image paste writes an image format supported by the target app.
- Password paste triggers PIN gate and must never paste until authorization succeeds.
- The popup must show an understandable fallback if foreground activation is denied by Windows.

## D. Global shortcut manager
- Assign shortcuts to application functions and category/subcategory open actions only.
- No per-item hotkeys.
- Detect duplicates within the app, system registration failures and reserved combinations.
- Allow record/edit, clear, restore defaults and enable/disable per binding.
- Suspend global shortcut handling while the user is recording a new shortcut to avoid the recorder triggering itself.
- Default screenshot shortcut: `Ctrl+Shift+Alt+S` (editable).
- Quick Paste target: `Win+V`; fallback: `Ctrl+Shift+Space` (editable).

## E. Password vault
- Credential records can contain service/title, URL, username and password.
- Username can be copied normally; password reveal/copy/paste requires PIN authorization.
- PIN must be exactly 4 or 6 numeric digits. Default recommendation: 6 digits.
- Unlock session begins at successful PIN entry and expires exactly 30 minutes later regardless of use.
- App restart, Windows restart, explicit lock and session expiry lock the vault.
- A local PIN reset requires strong warning and confirmation, then destroys all local password entries and local vault key. No PIN reset recovery flow exists.
- PIN attempts are throttled with progressive delays; do not silently lock out forever.
- Password values are encrypted at rest, excluded from FTS/search, diagnostics and logs, and never included in clipboard previews without authorization.

## F. Backup and restore
- Include clipboard history, categories, library items, image blobs, favorites, pinned state, app settings, shortcuts, screenshot tool defaults, upload history metadata and encrypted password-vault data.
- Use a separate strong backup passphrase; do not reuse the short PIN as backup encryption password.
- Create a portable authenticated encrypted backup file. Include format version, KDF parameters, salt, nonce/stream header, manifest, item counts and integrity metadata.
- Manual backup is always available. Scheduled backup is optional and disabled by default until configured.
- Restore supports Replace and Merge. Preview the operation before execution.
- Before Replace, create an internal rollback snapshot. Restore transactionally; on failure return to the pre-restore state.
- On cross-device restore, ask for the backup passphrase and allow the user to set a new vault PIN. This is explicit backup restore, not PIN recovery.

## G. Recycle Bin
- Applies to manually deleted library items and categories.
- Retention default: 30 days, user-configurable.
- Restore a single item, multiple items or a category tree.
- Resolve restore conflicts by offering rename, restore to another category or cancel. Never overwrite silently.
- Permanent deletion requires confirmation for bulk operations.
- History expiry and password-vault reset bypass Recycle Bin by design.

## H. Screenshot capture and editor
### H1. Capture
- User-defined global hotkey.
- Full-screen overlay on each connected Windows display.
- Pointer down + drag beyond a small threshold creates a region selection.
- A single click with no drag captures the clicked display at native resolution. Dragging can cross display boundaries.
- Escape cancels; Enter confirms an active region; show selection dimensions while dragging.
- Cancel and rebuild the session if a display is connected, disconnected, rotated or rescaled during selection.

### H2. Editor tools
- Select/Move/Resize.
- Pen: freehand strokes; default opaque; adjustable color and width.
- Arrow: line color/width, arrowhead size/style.
- Line: color, width and optional dash style.
- Rectangle and Ellipse: border color/width, fill color and fill opacity.
- Highlighter: color, width and opacity.
- Text: multiline text, family, size, weight, color, alignment and line spacing where practical.
- Text Stroke: independent enable/disable, outline color and width.
- Undo/Redo, Delete, Bring Forward, Send Backward, Bring to Front and Send to Back.
- Every element remains independently selectable and editable during the current session.
- No automatic blur or OCR. Manual opaque pen marks are flattened into the output.

### H3. Tool defaults
- A dedicated Settings section defines default color, width, shape/fill, opacity, arrowhead, text family/size/weight/color/alignment and Text Stroke settings.
- Each new screenshot session starts from configured defaults. Temporary edits during one session do not silently alter global defaults.
- Live preview and per-tool reset plus reset-all are required.

### H4. Export
- Copy, Save As, Print and Upload.
- Flatten annotations before all outputs.
- Save As opens a native file dialog and is default.
- Quick Save is disabled by default; if enabled, save to `Pictures/TAKWED Clipboard Pro` or user-selected directory.
- Filename: `TAKWED_YYYY-MM-DD_HH-mm-ss.png`; append a collision-safe suffix if necessary.
- Formats: PNG default; JPEG and WebP optional. PNG preserves transparency if applicable; JPEG requires a deliberate background choice if transparency exists.

## I. Upload integration
- BasePic is the initial default provider adapter, not a guaranteed permanent dependency.
- User must press Upload. No auto-upload.
- Upload the flattened final screenshot only.
- Use raw-body API for image payloads up to the documented 50 MB image API limit; do not rely on form upload for the 50 MB path.
- Omit `expires_in_days` to request provider default retention. Do not promise a 100-year or permanent lifetime.
- Save `page_url` as the short share link and `image_url` as direct link when returned.
- Store delete key encrypted locally and never log it.
- Keep local upload history metadata and a small local thumbnail; do not duplicate the full image by default.
- Show provider errors, rate limits and retry options. Do not bypass provider quotas.
- Before first upload, disclose that anyone with the link can view the image and that BasePic is an external provider.

## J. Settings and supporting screens
Implement every page in `docs/03_SCREEN_INVENTORY.md`, including General, Appearance, Language, Clipboard, History Retention, Privacy/Excluded Apps, Shortcuts, Password Security, Backup, Recycle Bin, Screen Capture, Editor Defaults, Save & Export, Upload Provider, Notifications, Storage, Updates, Diagnostics, About, Licenses and Help.
