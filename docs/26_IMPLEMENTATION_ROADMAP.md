# 26 — Implementation Roadmap

Implement in gated phases. Do not build every UI screen before proving the difficult native behavior.

## Phase 0 — Repository and specification audit
- Inspect current Git history, branches, working tree and README.
- Create traceability matrix for features/screens/tests.
- Confirm Electron supported version and dependency compatibility.
- Set up TypeScript strict mode, lint, formatting, CI and build scripts.
**Exit gate:** clean baseline build and test pipeline; no untracked user work overwritten.

## Phase 1 — Native Windows feasibility spike (highest risk)
- AddClipboardFormatListener + WM_CLIPBOARDUPDATE proof of concept.
- Electron main-process clipboard format reader.
- Win+V low-level hook proof of concept with exact-chord-only suppression.
- Focus restore and Ctrl+V send attempt.
- Custom titlebar/RTL controls and Snap Layout feasibility.
- Primary display capture proof of concept.
**Exit gate:** tested evidence on Windows 10/11 target matrix. If Win+V cannot be intercepted reliably, ship fallback shortcut and clearly mark limitation; never fake it.

## Phase 2 — Application foundation
- Main/preload/renderer process boundaries.
- Secure BrowserWindow configuration, custom app protocol and CSP.
- Window manager, tray, custom title bar and startup behavior.
- Design tokens, component primitives, localization and theme system.
- Database connection, migrations and repositories.
**Exit gate:** secure empty app shell with complete LTR/RTL and Light/Dark switching.

## Phase 3 — Clipboard History Engine
- Native listener integration.
- Supported format capture and file/folder exclusion.
- Fingerprinting and consecutive-only duplicate behavior.
- SQLite persistence and blob store.
- History screen, search, filters, retention and manual delete.
**Exit gate:** automated tests for all duplicate and retention scenarios plus Windows manual test.

## Phase 4 — Permanent Library
- Category tree and item models.
- CRUD, independent deep copies, drag/drop and bulk actions.
- Favorites/pinning and search.
- Library UI and Quick Add/Edit.
**Exit gate:** all category and item acceptance criteria pass.

## Phase 5 — Quick Paste and shortcuts
- Popup window and keyboard navigation.
- Win+V hook integration or verified fallback.
- Paste orchestration and foreground restoration fallback.
- Shortcut manager and conflict handling.
**Exit gate:** target apps tested with text, rich text, URLs and images; no unintended key capture.

## Phase 6 — Password Vault and Backup
- Key management, PIN session timer and reset flow.
- Credential UI and secure IPC.
- Backup archive, passphrase KDF, streaming authenticated encryption.
- Replace/Merge restore and rollback.
**Exit gate:** security review and cross-device restore test including passwords.

## Phase 7 — Recycle Bin and supporting data screens
- Recycle Bin, retention and conflict resolution.
- Upload history metadata and storage management.
- Diagnostics and notification center.
**Exit gate:** restore/delete edge cases pass.

## Phase 8 — Screenshot capture and editor
- Capture overlay and click-vs-drag behavior.
- Fabric canvas and annotation tools.
- Text/font/RTL/Text Stroke QA.
- Undo/Redo and z-order.
- Flatten/export/Copy/Save As/Print.
- Regression tests for anchored handles, constrained shapes, endpoint editing, fixed zoom levels, panning and native-resolution export.
**Exit gate:** pixel and interaction tests on supported DPI scales.

Windows evidence and remaining DPI and print checks are recorded in the [Screenshot capture and editor](17_SCREEN_CAPTURE_EDITOR.md).

## Phase 9 — Upload provider integration
- BasePic adapter, privacy notice, progress, errors and delete.
- Provider terms/quota/privacy verification.
- Upload history.
- Verify the public URL, copy it to the Windows clipboard and display the saved link. Cover copy-only retry and duplicate submission in the desktop suite.
**Exit gate:** live upload smoke test, direct/share link validation, delete test and release-gate record.

See the [Screenshot capture and editor](17_SCREEN_CAPTURE_EDITOR.md) and [provider release gate](28_RISKS_AND_OPEN_GATES.md) for the scope of the live test.

## Phase 10 — Complete premium UI/UX pass
- All screens in inventory and all dialogs.
- Rich interaction and animation pass.
- Responsive layouts and visual QA.
- Accessibility and reduced motion.
- Arabic/English proofing.
- Settings now has keyboard-operable search, persisted and draft controls, scoped defaults, and a dedicated shortcut recorder. The Windows tests verify conflicts against another process and preserve the previous registration when changes fail. The audit tracks remaining Windows sign-in, accessibility and hardware coverage.
**Exit gate:** no dead controls, visual regression matrix and manual UX sign-off.

See the [Settings behavior](21_SETTINGS_DEFAULTS.md).

The [Design system](07_DESIGN_SYSTEM.md) adds cross-route coverage, fixes shared record/menu and failure handling, and records the visual and native limits of this preview. Its [Acceptance criteria](25_ACCEPTANCE_CRITERIA.md) tracks the remaining release checks.

## Phase 11 — Hardening and release
- Performance profiling and memory leak checks.
- Dependency/license/security audit.
- Installer, update workflow and GitHub Actions.
- Documentation, README, changelog and release notes.
- Windows clean-install, upgrade and uninstall tests.
**Exit gate:** all acceptance criteria and release checklist complete.

## Execution rule
Each phase must leave the repository buildable. Do not mark a phase complete without test evidence and an updated traceability matrix.
