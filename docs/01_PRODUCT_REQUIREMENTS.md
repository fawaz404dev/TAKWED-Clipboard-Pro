# 01 — Product Requirements

## 1. Goals
- Persist supported clipboard items beyond the lifetime of the Windows clipboard and across application/device restarts.
- Make recurring content easy to organize into an unlimited nested category tree.
- Make the most-used content available through a fast popup without opening the main window.
- Protect explicitly saved password entries behind a 4- or 6-digit PIN gate.
- Allow complete local migration through encrypted portable backups.
- Provide a screenshot workflow that replaces the need for a separate basic capture/annotation tool.
- Deliver a visually distinctive, richly interactive and fully bilingual Windows application.
- Publish the product free and open source under GPL-3.0-only.

## 2. Non-goals
- Cloud synchronization or online accounts.
- Clipboard management of files, folders, archives or arbitrary file-manager payloads.
- OCR or text extraction from screenshots.
- Automatic sensitive-data detection/redaction as a guaranteed security feature.
- Window-specific capture.
- Remote administration, telemetry, analytics or advertising.
- A paid/Premium edition.

## 3. Functional requirements
### FR-CLIP — Clipboard capture
The app shall listen for clipboard changes using an event-driven Windows listener. It shall capture supported text, HTML/RTF text representations, links/bookmarks, images, and manually classified code/credential entries. It shall ignore file/folder payloads and unsupported formats. It shall preserve enough format information to paste rich content when available.

### FR-HISTORY — History
The app shall persist history locally, show the latest items first, group only consecutive identical copies and increment a visible count. A repeated item after an intervening different item shall create a new history record. Users shall search, filter, preview, pin/favorite if applicable, save to the library, delete one/many/all and configure retention.

### FR-LIB — Permanent library
Users shall create unlimited nested categories and manually add text, links, code snippets, usernames, password entries and images. Items and categories shall be editable, movable, copyable, reorderable and deletable. Copying an item/category shall create independent records; edits to one copy must never change another.

### FR-POP — Quick Paste
The popup shall provide history, library, categories, favorites and search. Selecting a normal item shall place its content on the OS clipboard, close the popup and attempt to restore the previous foreground app and send Ctrl+V. If Windows denies foreground activation, the content remains copied and the UI explains the fallback. Password items require successful PIN authorization.

### FR-HOTKEY — Shortcuts
The app shall target Win+V as the Quick Paste shortcut. A native proof of concept must establish whether the chord can be intercepted reliably. Other functions and categories may use user-defined global shortcuts. Shortcuts are assigned to functions and categories only, never individual content items.

### FR-VAULT — Password vault
Password entries are manually created/classified and encrypted. PIN length is 4 or 6 digits. Unlock duration is exactly 30 minutes from successful PIN entry, not from last use. Restarting the app or Windows locks the vault. A local PIN reset irreversibly deletes local password records and the local vault key. There is no PIN recovery.

### FR-BACKUP — Backup/restore
A backup includes history, library, categories, images, settings, shortcuts, password vault ciphertext, upload history and necessary metadata. It is encrypted and portable. A separate strong backup passphrase is required for a backup that includes passwords. Restore supports replace and merge modes, validates integrity and rolls back safely on failure.

### FR-RECYCLE — Recycle Bin
Manual deletion of library items/categories is recoverable for a configurable period. History retention cleanup is not sent to the Recycle Bin. Password-vault reset is destructive and does not place passwords in the Recycle Bin.

### FR-CAPTURE — Screenshot
A configurable hotkey opens selection overlays on the connected displays. Dragging selects a region within or across displays. A single click captures the entire clicked display at its native resolution.

### FR-EDITOR — Annotation editor
The editor supports selection/move/resize, freehand pen, arrow, line, rectangle, ellipse, highlighter and text. Each object has independent properties. Text supports the bundled font families and independent Text Stroke. Undo/redo and z-order are required. Annotations remain editable during the session and are flattened for all outputs.

### FR-EXPORT — Export
Copy writes the flattened image to the clipboard. Save As opens a save dialog and is the default. Print opens the Windows print dialog. Quick Save is optional and disabled by default; its default directory is Pictures/TAKWED Clipboard Pro. Automatic names contain a prefix and date/time to seconds with a collision-safe suffix.

### FR-UPLOAD — Upload
Upload occurs only after explicit user action. BasePic is the initial provider adapter, subject to release-gate validation. Do not send an expiry field; provider default retention applies. Store short share URL, direct image URL and encrypted delete key where available. Never auto-upload or upload any other clipboard content.

## 4. Non-functional requirements
- Security: strict Electron isolation, validated IPC, safe storage, no sensitive logging.
- Reliability: atomic persistence, backup verification, crash-safe restore, graceful native hook shutdown.
- Performance: event-driven clipboard monitoring, no constant expensive polling, virtualized long lists, responsive UI.
- Accessibility: keyboard navigation, visible focus, screen-reader labels, reduced motion.
- Localization: full en-US and ar-EG locale resources with true LTR/RTL layout.
- Maintainability: strict TypeScript, modular services, migrations, tests, dependency/license inventory.
- Distribution: Windows NSIS installer, GitHub Releases, checksums and release notes.

## 5. Quality gates
A release is blocked if: Win+V is claimed without proof; any password appears in logs/search/normal preview; backup restore corrupts data; any visible control is nonfunctional; Arabic layout is merely right-aligned rather than directionally correct; or a prohibited feature has been added.
