# Changelog

This file summarizes user-facing changes in the Windows developer preview. Packaged artifacts and release-specific hashes belong on [GitHub Releases](https://github.com/fawaz404dev/TAKWED-Clipboard-Pro/releases).

## 0.1.1 developer preview

### Workspace

- Updated the sidebar, shared record toolbars, settings navigation, and the About page. The workspace supports English and Arabic in both layout directions and all theme modes.
- Quick Paste shows separate username and password actions for protected entries. The app checks the original destination before sending automated paste and offers a clipboard fallback when necessary.
- The vault contains credential editing, protected copy, PIN changes, automatic lock, and a timed password reveal.

### Screenshots and Windows integration

- Capture can start on a connected display and a drag can span display boundaries. The editor offers editable annotations with flattened export.
- Screenshot upload shows the share link and supports automatic clipboard copy with a manual retry action.
- Win+V and Print Screen overrides can be enabled individually. Windows startup, tray residency, and manual Exit have separate handling and tests.

### Data and reliability

- Improved loading the first page of large clipboard histories and reduced main-process stalls during encrypted backup creation.
- Refined cancellation and rollback paths for backup, restore, capture, and uploads. Existing version-one backup archives remain compatible.
- Added bounded renderer recovery and redacted diagnostics. See the [acceptance report](docs/FINAL_RELIABILITY_ACCEPTANCE_REPORT.md) for measurements and remaining release gates.

## 0.1.0 developer preview

- Established the Windows x64 desktop foundation with a native clipboard listener, local history, a permanent library, Quick Paste, credential storage, and portable backups.
- Added display capture, an annotation editor, user-initiated sharing, localized UI, and an NSIS installer.
