# 05 — User Flows

## Flow 1: Copy and retrieve later
1. User copies text/link/image in any supported application.
2. Native clipboard listener sends a change event.
3. Main process reads supported formats and validates size/type.
4. Fingerprint is calculated; if same as current top record, increment consecutive count; otherwise insert a new history item.
5. User presses Win+V (if hook verified) or fallback shortcut.
6. Popup opens with recent history focused.
7. User searches/selects item and presses Enter.
8. App writes selected payload to OS clipboard, closes popup, restores target focus and sends Ctrl+V.
9. If focus restore is denied, app leaves payload copied and shows a non-blocking “Press Ctrl+V” fallback.

## Flow 2: Consecutive duplicate logic
- A, A, A → one record A with count 3.
- A, B, A → records A(new), B, A(old). New A count is 1; old A remains unchanged.
- The fingerprint must include normalized content type and payload bytes; do not merge semantically different rich/plain formats without a deliberate normalization policy.

## Flow 3: Save to permanent library
1. Select history item.
2. Choose Save to Library.
3. Select existing category or create a new category.
4. App creates a new library record with a new ID and independent content.
5. Editing/deleting history record does not affect library copy and vice versa.

## Flow 4: Duplicate category
1. Open category menu → Duplicate.
2. Choose destination parent and copy options.
3. App deep-copies category subtree and items with new IDs.
4. Blob data may be deduplicated physically by SHA-256.
5. User edits copy; original remains unchanged.

## Flow 5: Password creation and use
1. User creates a credential record and chooses Password type.
2. If vault not configured, setup asks for 4- or 6-digit PIN and confirmation; recommend 6 digits.
3. Password is encrypted with a random vault key; local key wrapping is protected by Windows DPAPI through asynchronous safeStorage and PIN-gated unlock logic.
4. On password reveal/copy/paste, request PIN if locked.
5. Successful entry unlocks for 30 minutes from that instant.
6. Subsequent use does not extend the deadline.
7. App restart or Windows restart clears authorization and requires PIN again.
8. PIN reset destroys the local vault key and local password entries after a clear destructive confirmation.

## Flow 6: Backup and cross-device restore
1. User chooses Create Backup.
2. Full backup includes passwords by default.
3. User selects destination and enters a separate strong backup passphrase.
4. App creates a consistent SQLite/blob snapshot, packages it, encrypts it with authenticated streaming encryption and writes atomically.
5. User moves backup file to a new Windows installation using their own storage method (not cloud sync built into the app).
6. On new device, install app, choose Restore, select file and enter backup passphrase.
7. App validates integrity and previews data.
8. User chooses Replace or Merge.
9. App restores all content; password vault key is rewrapped locally and user sets a new 4/6-digit PIN.
10. Restore is verified; failed restore rolls back.

## Flow 7: Forgotten PIN
1. User chooses Reset Password Vault.
2. App warns that local passwords will be irreversibly deleted by the reset operation.
3. User confirms.
4. App destroys local vault key and password entries; all other data remains.
5. User can configure a new PIN for future entries.
6. An existing encrypted backup can only restore old passwords if the user still has that backup and its separate backup passphrase. This is not recovery of the forgotten PIN.

## Flow 8: Screenshot selection
1. User presses screenshot hotkey.
2. App snapshots connected displays and shows an overlay on each screen.
3. User drags: selection rectangle is created; dimensions update while dragging.
4. User releases: selected region is cropped and sent to editor.
5. A click sends the clicked display to the editor. A drag can extend across multiple displays.
6. Escape cancels before editor.

## Flow 9: Annotate and export
1. User selects Pen/Arrow/Line/Rectangle/Ellipse/Highlighter/Text.
2. Tool uses saved default properties.
3. User draws/adds object; it remains independently selectable.
4. User selects object and changes color/width/fill/text/stroke.
5. User moves/resizes/reorders objects; Undo/Redo works.
6. Copy/Save As/Print/Upload generates a flattened image snapshot.
7. Original screenshot is not mutated in storage unless user explicitly saves a new file.

## Flow 10: Upload
1. User presses Upload.
2. First-time privacy notice explains external hosting and link visibility.
3. App strips metadata locally and checks supported image format/size.
4. Main process sends the flattened image to BasePic using the documented API.
5. App displays upload progress and allows cancel where possible.
6. On success, store page URL, direct image URL, remote ID and encrypted delete key in local history.
7. User can copy/open links or request deletion where provider supports it.
8. No expiration parameter is sent; provider default applies.

## Flow 11: Change language and direction
1. User switches English ↔ Arabic.
2. Locale changes immediately and persists.
3. Root `lang` and `dir` update.
4. Logical layout moves sidebar, window controls, alignment and directional motion.
5. Focus, selected record, current route and open dialog state remain stable.
6. Code, URLs, emails and paths stay in LTR islands.

## Flow 12: Quick Save
1. User enables Quick Save in settings; default is off.
2. User captures and edits screenshot.
3. Quick Save uses configured directory, default `Pictures/TAKWED Clipboard Pro`.
4. Directory is created if missing; filename uses timestamp to seconds.
5. Collision appends `-01`, `-02`, etc.
6. Success toast offers Open Image and Open Folder.
