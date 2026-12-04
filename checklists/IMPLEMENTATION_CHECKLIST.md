# Implementation Checklist

## Foundation
- [ ] Inspect repository and preserve existing work.
- [ ] Confirm supported Electron stable line and pin dependencies.
- [ ] Configure strict TypeScript, Vite, Electron main/preload/renderer.
- [ ] Configure sandbox, context isolation, CSP and custom protocol.
- [ ] Create design tokens and component primitives.
- [ ] Create en-US/ar-EG localization and direction switching.
- [ ] Create SQLite migrations and repository layer.

## Native Windows proof of concept
- [ ] AddClipboardFormatListener works.
- [ ] WM_CLIPBOARDUPDATE event reaches main process.
- [ ] Win+V low-level hook exact chord tested.
- [ ] No unrelated keystrokes observed or logged.
- [ ] Foreground restore and Ctrl+V fallback tested.
- [ ] Custom titlebar controls adapt RTL/LTR.
- [ ] Snap Layout/resize behavior tested.

## Features
- [ ] Clipboard history and duplicate grouping.
- [ ] History retention and privacy controls.
- [ ] Library/category deep copy and drag/drop.
- [ ] Quick Paste and shortcut manager.
- [ ] Password vault and PIN session expiry.
- [ ] Encrypted backup/restore including password data.
- [ ] Recycle Bin.
- [ ] Screenshot capture overlay.
- [ ] Screenshot editor and all annotation tools.
- [ ] Save As, Quick Save, Copy and Print.
- [ ] BasePic upload and Upload History.
- [ ] Settings, Help, About, Diagnostics and Updates.

## Quality
- [ ] All screens in LTR/RTL and Light/Dark.
- [ ] Reduced-motion and accessibility review.
- [ ] Performance profiling and stress tests.
- [ ] Security review and license scan.
- [ ] Windows installer and update tests.

## Verification record, 2026-12-02

- [x] Repository and remote inspected before editing.
- [x] Strict build, SQLite baseline, protected Renderer IPC and custom app protocol executed on Windows.
- [x] Native clipboard listener delivered a real plain-text/HTML change event to Electron.
- [x] Native hook installed and uninstalled. Physical Win+V interception remains open.
- [x] Electron smoke tests covered history semantics through SQLite, independent library records, backup and vault round-trip, capture/editor export and locale or theme changes.
- [x] The unsigned installer was built and passed clean install, packaged launch and uninstall.
- [ ] Full feature acceptance and supported Windows matrix complete.

See the [Reliability verification](../docs/FINAL_RELIABILITY_ACCEPTANCE_REPORT.md) for coverage and remaining cases.

## Screenshot editor regression verification, 2026-12-02

- [x] Windows region and full-screen capture at 125% display scaling. Shape manipulation, viewport zoom and panning exercised in the editor suite.
- [x] Save As, Quick Save, Copy Image and print document verified. The native print dialog opened and the editor recovered from cancellation.
- [x] Real synthetic upload to BasePic, automatic and manual Windows clipboard readback and remote deletion. Upload history and copy-only retry covered in the editor suite.
- [x] The editor audit's unsigned Windows x64 package built and passed the packaged executable smoke test.
- [ ] Physical print output, additional display scaling and long-session profiling.

See the [Screenshot capture and editor](../docs/17_SCREEN_CAPTURE_EDITOR.md) for the evidence and full scope.

### Multi-display capture follow-up

- [x] Full capture from each of four connected Windows displays and native-pixel crop at 125% scaling.
- [x] Cross-display drag, transparent gaps, sender ownership, session cleanup, partial capture failure and Escape tested with controlled display fixtures.
- [ ] Physical display hot-plug, additional DPI combinations, HDR and RDP.

[Multi-display capture](../docs/17_SCREEN_CAPTURE_EDITOR.md)

## Settings regression verification, 2026-12-02

- [x] All nine categories visited in English and Arabic with Light and Dark themes, keyboard navigation, and minimum-size wheel and scrollbar interaction.
- [x] Immediate settings, grouped saves, scoped resets, rollback under a real SQLite lock, and persistence across restart.
- [x] Native shortcut conflict from a separate Windows process, preservation of the old binding on failure, replacement and a Windows keyboard Quick Paste launch.
- [x] Unsigned Windows x64 NSIS build and packaged launch with a controlled startup approval case.
- [ ] Windows startup at actual sign-in, physical display-scale matrix and assistive technology review.

See the [Settings behavior](../docs/21_SETTINGS_DEFAULTS.md) for exact checks and screenshots.

## Application-wide UI regression

- [x] Main routes rendered with isolated synthetic data in both language directions and both themes.
- [x] Scoped record menu, long-record preservation, root category edit, SQLite confirmation retry, and independent Quick Paste focus/selection verified.
- [ ] Full control-state permutations, native Snap Layout and tray matrix, assistive technology, physical DPI matrix and sustained performance profiling.

The [Acceptance criteria](../docs/25_ACCEPTANCE_CRITERIA.md) records current outcomes and remaining product gaps.

## Quick Paste Windows verification

- [x] A native custom shortcut opened Quick Paste from a standalone Windows Forms destination. The original focused textbox received the exact synthetic content.
- [x] Windows clipboard fallback, temporary edits, active PIN authorization and source history preservation passed in an isolated profile.
- [x] Nested navigation, search with 10,000 records, saved copies, image previews and both layout directions passed.
- [x] The optional Win+V hook registered and unregistered on Windows 11 x64. English and Arabic Settings, restart persistence, controlled popup dispatch, failure rollback and overlapping pause events passed.
- [ ] Physical Win+V takeover, elevated and remote targets, and in-application rich/image delivery matrix.

[Quick Paste behavior](../docs/43_WINDOW_TRAY_POPUP_SPEC.md)

## Print Screen replacement verification

- [x] The Windows hook delivered unmodified Print Screen to the capture overlay only while the setting was active. A downstream hook confirmed routing on disable and quit.
- [x] Tested persistence, a hidden main window, repeat suppression, release-only input, Win+V coexistence and failed registration rollback.
- [x] Installed the x64 package in a temporary location, toggled both replacements, and removed the test installation.
- [ ] Verify physical Print Screen and Fn variants across the supported Windows matrix.

## Windows shortcut resilience

- [x] Tested real Windows input routing for both shortcuts with marked synthetic key events and a downstream observer.
- [x] Repeated clipboard pressure, shortcut queue saturation, stale event, operating-system transition and recovery checks three times.
- [x] Verified both shortcuts and re-registration with marked Windows input in the final installed package.
- [ ] Verify physical keyboards, remoting, and conflicting third-party applications across supported Windows builds.

## Windows startup and tray lifecycle

- [x] Verified installed per-user startup registration, Windows disapproval, re-enable, removal and hidden command launch.
- [x] Verified the Windows tray shell, custom X, Alt+F4, duplicate launches, background input and clipboard notifications, and explicit Exit.
- [x] Verified clean installation, NSIS upgrade retaining the legacy startup entry, and uninstall cleanup of Run and StartupApproved state.
- [ ] Verify an actual sign-in with startup enabled and disabled, and repeat on Windows 10.

## Performance and reliability audit

- [x] Compare packaged history, search, Quick Paste, backup, vault and idle behavior with 100,000 history and 10,000 library items.
- [x] Verify legacy backup format, crypto cancellation and renderer recovery, including redacted diagnostics.
- [x] Complete the Windows Electron regression suite, with separate tracking for the installed and guarded fixtures.
- [x] Verify the native listener lifecycle, clean NSIS install/uninstall, update from 0.1.0 and renderer recovery in the final Windows package.
- [ ] Verify hours-long resource use, live restore under storage exhaustion and the broader Windows hardware matrix.
