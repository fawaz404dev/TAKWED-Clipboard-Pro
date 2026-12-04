# 25 — Acceptance Criteria

A feature is accepted only when its functional behavior, visual behavior, accessibility, localization, security, persistence, error handling and tests are complete.

## AC-001 Clipboard capture
- Given a supported text/link/image copy in another app, when Windows reports a clipboard update, then the app stores the supported content without requiring the main window to be open.
- The listener is event-driven and does not poll the entire clipboard continuously.
- Unsupported file/folder/ZIP payloads are ignored.
- Clipboard contention does not crash the app or stop future capture.
- App-originated paste/copy writes are not accidentally re-captured as new history items.

## AC-002 Consecutive duplicate grouping
- A→A→A results in one record with count 3.
- A→B→A results in two A records and one B record in correct chronological order.
- The consecutive count remains internal. History and Quick Paste show no repeat-count badge.

## AC-003 History persistence and retention
- History survives app and Windows restart.
- Default retention is 30 days and user can select 3, 10, 15, 30, 100 or custom days.
- Expired history is purged according to the selected retention and does not delete permanent library copies.
- Manual delete-one, delete-selected and clear-all work.

## AC-004 Library and categories
- Unlimited nested categories can be created and navigated.
- Invalid parent/child cycles are rejected.
- Duplicate category/item creates independent IDs and data records.
- Editing one copy never changes another.
- Move, copy, drag/drop, reorder, favorites, pinning and bulk actions work.
- Category deletion handles descendants/items explicitly.

## AC-005 Quick Paste
- Win+V opens Quick Paste only when replacement is enabled and the native hook successfully queues the exact chord. Disabling replacement or exiting TAKWED returns the chord to Windows. The configurable Quick Paste shortcut remains independent.
- Popup keyboard navigation is complete.
- Shared search and category/type selectors keep their labels, keyboard behavior, theme and logical order in both locales. The selector menu stays inside the popup and Escape dismisses the menu before the popup. [Layout and localization](09_LOCALIZATION_RTL_LTR.md)
- Selecting content writes correct OS clipboard formats.
- Foreground restore/paste works where Windows allows; failure leaves content copied and shows Ctrl+V fallback.
- Password actions always require PIN while locked.
- Each protected credential appears in its own card with a title and separate username and password action groups. Password copy stays inside the password group. Cards and keyboard actions follow the reading order in both locales. Username paste works while locked, and the username action is disabled when the credential has no username.

## AC-006 Shortcuts
- Function/category shortcuts can be created, changed and cleared.
- No per-item shortcuts are exposed.
- Conflicts and OS registration failures are shown.
- Recorder does not trigger registered shortcuts while recording.

## AC-007 Password vault
- 4- and 6-digit PINs are accepted; invalid lengths/characters rejected.
- Unlock expires exactly 30 minutes from entry even if used repeatedly.
- App/Windows restart locks the vault.
- Wrong PIN does not reveal secrets and is throttled.
- Local PIN reset deletes local password data/key and leaves non-password data intact.
- Passwords are absent from search index, normal UI DOM, logs and diagnostics.
- Windows Electron verified locked-action continuation, PIN change failure under an SQLite write lock, typed reset and restart lock. The themed native reveal dialog was checked in English/light and Arabic/dark with synthetic entries. The Hide button, Escape and the automatic deadline dismissed it. [Password vault security](15_PASSWORD_VAULT_SECURITY.md)

## AC-008 Backup/restore
- Full backup includes all defined data including encrypted password vault.
- Backup requires separate passphrase and uses authenticated encryption.
- Cross-device restore works with backup passphrase and new PIN setup.
- Wrong passphrase/corruption fails without modifying current data.
- Replace and Merge behavior matches preview.
- Restore crash/failure rolls back to pre-restore profile.

## AC-009 Recycle Bin
- Manual library deletes can be restored during retention.
- Default retention is 30 days and is configurable.
- History expiry and vault reset do not enter Recycle Bin.
- Permanent delete requires confirmation.

## AC-010 Screenshot capture
- The optional Print Screen replacement routes the unmodified key exclusively to the TAKWED capture entry point while registered. Disabling it or quitting restores Windows routing. Win+V and the configurable screenshot shortcut remain independent.
- Drag captures the selected native-pixel region within or across displays, with transparent gaps outside display bounds.
- A single click captures the clicked display at native resolution, including displays in portrait orientation or with a different DPI.
- Escape cancels.
- High DPI coordinates match visible selection.
- Escape closes every overlay. Display topology changes invalidate pending selections. A stale or different overlay cannot commit another display's capture ID.
- Windows E2E verified full captures on four physical displays, including a rotated display and mixed 100%/125% scaling. Synthetic tiles verified the cross-display pixel seams, transparent gaps, unavailable display handling and topology invalidation. [Multi-display capture](17_SCREEN_CAPTURE_EDITOR.md)

## AC-011 Screenshot editor
- Select, Pen, Arrow, Line, Rectangle, Square, Ellipse, Circle, Highlighter and Text support the documented interactions.
- Each object is individually selectable/movable/resizable/editable.
- Rectangles and ellipses resize from four corners and four edges with the opposite side anchored. Circles and squares preserve equal dimensions. Lines and arrows expose editable endpoints.
- Selection and transforms preserve image coordinates at Fit and 50%, 75%, 100%, 125%, 150% and 200%, including after panning or resizing the editor window.
- Text supports Arabic/English/mixed content and Text Stroke.
- Z-order, Undo and Redo work.
- Manual pen masking is flattened into exported image.
- No OCR or automatic blur is present.

## AC-012 Export and Save
- Copy exports flattened image to OS clipboard.
- Save As opens a native dialog and is default.
- Quick Save is off by default; when enabled it uses configured folder and timestamp naming.
- Filename collisions never overwrite existing files.
- Print previews the flattened image, opens the Windows print dialog from the preview and offers a way back if the native response stalls.
- Supported export actions render the current screenshot and annotations at original resolution. Selection and hover controls stay out of the output. PNG and WebP preserve supported transparency, and JPEG composites on white.

## AC-013 Upload
- Upload occurs only after explicit user action.
- Provider receives only flattened screenshot and no custom expiry parameter.
- Short share link and direct link are stored when returned.
- Verify and copy the public share-page URL to the Windows clipboard after committing the upload. The result shows the same selectable URL, an explicit copy status and manual Copy Link and Open Link actions.
- A clipboard failure preserves the successful upload. Retrying the copy uses the saved URL. Upload history shows the provider, timestamp, thumbnail, share URL and status, with copy and open actions for active uploads.
- Delete key is encrypted and never logged.
- Failure leaves local image intact and supports retry.
- User is warned that anyone with link may access upload.

See [Screenshot capture and editor](17_SCREEN_CAPTURE_EDITOR.md) for the Windows test results and outstanding verification for AC-011 through AC-013.

## AC-014 UI/UX and localization
- All screens and dialogs have designed states and real interactions.
- Every component supports LTR and RTL; titlebar controls move to logical inline-end.
- Language and theme switch live without restart.
- Layout works at supported window sizes and 100–200% scaling.
- Motion respects reduced-motion setting.
- No dead buttons, placeholder content or fabricated data.

## AC-015 Privacy/security
- No telemetry, analytics, ads, account sign-in or cloud sync.
- Renderer is sandboxed with context isolation and no Node integration.
- IPC sender and payload are validated.
- Logs and diagnostics contain no clipboard content or secrets.

## AC-016 Release
- GPL-3.0-only license and separate trademark policy are present.
- Installer builds on Windows CI.
- Release contains notes, checksums and dependency/license report.
- Code signing status is stated truthfully.

## AC-017 Settings and shortcut management

- Settings search locates real controls in English and Arabic. Arrow keys navigate results, Escape returns to search, and opening a result focuses the matched control or section heading. The selected category and unsubmitted drafts remain available while using the workspace.
- Immediate controls show the committed value. Grouped settings explain dirty and invalid values, preserve failed edits, and survive restart after a successful save.
- Scoped reset affects the intended preferences. Restore Defaults preserves onboarding, clipboard privacy, startup consent, upload availability, custom shortcut assignments, and the selected Quick Save path. Shortened retention shows estimated permanent removals before confirmation.
- The recorder validates input before submitting it. A user can explicitly confirm, cancel, reset, or clear an assignment. Windows registration and SQLite commit must succeed before the previous chord is released. Registration and save failures preserve the previous working assignment.
- Windows integration indicates whether Win+V is left to Windows, registered for TAKWED, paused or unavailable. Failed registration leaves the saved option unchanged.
- A saved replacement retries transient failures after a session transition. Re-register Windows shortcuts reinstalls the enabled replacements and keeps the saved preferences. Old queued events do not launch either surface after a disable/re-enable cycle.
- Windows startup is opt-in. Packaged builds check the Windows approval state, and development builds explain why this control is unavailable.
- Native X and Alt+F4 retain the background process and tray. The actual Windows tray restores one workspace, routes menu actions, and provides the normal Exit command.
- Windows Electron Settings and native verification results are recorded in the [Settings behavior](21_SETTINGS_DEFAULTS.md).

## AC-018 Shared interaction and application-wide visual verification

- Confirmations keep the selected operation and explain failures in place. Pending actions prevent duplicate submission and dismissal until resolution.
- Record actions stay inside the window, preserve row identity and return focus after keyboard dismissal. Title edits preserve the full stored content. The list offers Next only when a later result exists.
- Quick Paste tracks the selected result by ID and validates the application targeting and clipboard sequence before automatic paste. The manual paste fallback remains available when Windows does not allow automatic paste.
- Main routes are exercised in both languages and both themes at minimum and standard sizes. Native, accessibility and hardware gaps are recorded in the UI audit acceptance report.
- Shared dialog headers remain visible while the body scrolls. Keyboard search focus stays visibly outlined in emulated forced colors. Compact upload rows reserve space for metadata, and capture dimensions stay inside the display. [Design QA matrix](46_DESIGN_QA_MATRIX.md)

## Verification summary for the 0.1.0 developer preview

AC-014 regression coverage now includes a minimum-size Windows Electron window with overflowing Settings content. Mouse-wheel scrolling and scrollbar dragging passed in English Light and Arabic Dark.

The [Reliability verification](FINAL_RELIABILITY_ACCEPTANCE_REPORT.md) records exact host details and outcomes. Native clipboard notifications and rich/plain reads, internal duplicate grouping, independent library persistence, basic recycle restore, password-inclusive backup round-trip, capture geometry and PNG export, and live locale/theme changes have executable evidence.

Win+V replacement, the cross-application paste and cross-device backup matrix, Windows startup at actual sign-in, full accessibility coverage, signed updates, and the supported Windows and DPI matrix remain open. The preview uses the configured fallback hotkey. Editor and Settings evidence is in their respective audits.

### Quick Paste audit follow-up

AC-005 now has guarded Windows evidence for exact text delivery into a standalone Windows Forms process after the native custom shortcut. The same local environment verified actual clipboard fallback after a temporary edit and a PIN-authorized password selection. The [Quick Paste behavior](43_WINDOW_TRAY_POPUP_SPEC.md) records the Electron regressions and remaining release matrix.

### Win+V opt-in verification

On Windows 11 Pro x64 build 26300, the native smoke test registered and unregistered the hook. The Win+V Electron regression covered activation and deactivation in English and Arabic, persistence after restart, registration failure, SQLite write contention, overlapping lock and suspend events, and an opened Quick Paste window through a controlled native callback. The physical chord and suppression of Windows Clipboard History still require manual verification on supported builds.

The unsigned x64 NSIS installer passed a clean install and uninstall in a temporary directory. The installed app registered and released the Win+V hook from Settings.

The final Windows Electron suite recorded 51 passes, one cross-display capture test that passed on retry and four skipped live tests. All 18 unit tests, type checking, lint and native smoke passed.

### Print Screen opt-in verification

Windows 11 Pro x64 build 26300 routed marked `VK_SNAPSHOT` events through the real native hook. A second hook observed downstream events only when the replacement was disabled, paused, modified or TAKWED had quit. Automated coverage exercised key repeat, release-only events, Win+V coexistence, rollback on failure, restart persistence, Arabic Settings and capture with the main window hidden. Synthetic display pixels covered opening the overlay. A separate test captured a region and each connected display at native resolution. Lint, type checking, all 18 unit tests and native smoke passed. Physical key and Fn behavior on supported Windows builds remain open.

The unsigned x64 NSIS installer passed clean installation and uninstall in a temporary directory. The installed app enabled and disabled both replacement switches.

### Windows shortcut resilience audit

The test environment was Windows 11 Pro x64 build 26300 with Electron 45.5.0. A second low-level hook distinguished events TAKWED consumed from events it forwarded. It swallowed only marked test events. The hardware-specific checks remain separate.

| Scenario | Observed outcome |
|---|---|
| Left and right Win, Ctrl+Win+V, V pressed before Win, unmodified and modified Print Screen | Both Win keys worked with the exact chord. Other sequences reached the downstream hook. |
| Holding a key, repeated key-down events, release-only Print Screen, and disabling Win+V before release | One action per accepted press. The matching release stayed consumed after disabling. The release-only Print Screen event started the overlay. |
| Win released while V stays held, and TAKWED-generated Ctrl+V | The paste-readiness guard still detected the held V. The marked Ctrl+V test events passed the hook, and V release cleared the guard. |
| 150 clipboard notifications and a blocked main thread | Both hotkeys reached the app independently of the full clipboard queue. |
| Ten rapid capture presses with the main thread blocked | Eight drained from the bounded shortcut queue. The two excess press/release pairs reached the downstream hook. The accepted requests opened one overlay. |
| Disable and re-enable before the main thread receives queued input | Both old actions were discarded. The next press was accepted. |
| Foreground changed before Win+V application dispatch | The controlled callback opened Quick Paste without taking a paste target. |
| Lock plus suspend/resume and transient registration failure after unlock | Both choices stayed paused while locked. The failed Win+V registration recovered on retry. |
| Capture source unavailable | The visible workspace showed the localized capture error. The next Print Screen press succeeded after the source recovered. |
| Simulated hook loss despite saved opt-in | Both keys passed downstream until Re-register Windows shortcuts installed the replacements again. |

The resilience scenario passed three consecutive runs. Remaining verification includes physical key and Fn behavior, Windows 10 and other Windows 11 builds, RDP, clipboard history and Snipping Tool settings permutations, and competing third-party hooks. Windows does not notify the app when it silently removes a timed-out low-level hook. [Microsoft low-level hook behavior](https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelkeyboardproc)

Guarded live clipboard coverage passed for text and HTML notifications, Quick Paste with edited text, username paste, and PIN-authorized fallback. Twice, the separate Windows Forms target lost foreground ownership before the focus harness could attempt automatic paste. The harness stopped before dispatching keys to an unintended application.

The final unsigned x64 installer passed clean install and uninstall in a temporary directory. Marked Windows key events opened Quick Paste and the capture overlay from the installed executable. The installed repair action registered the enabled replacement again. A downstream observer confirmed the disabled shortcuts were forwarded.

### Windows startup and tray lifecycle verification

Windows 11 Pro x64 verified real Windows startup registration, disapproval and re-enable, hidden command launch, primary-instance restoration, real tray interaction, X and Alt+F4, and shutdown. The unsigned package passed clean installation, NSIS upgrade from 0.1.0 with the startup command retained, and uninstall with the startup values removed and no installed process left running. An actual sign-out/sign-in and Windows 10 verification remain open. [Windows startup and tray](APPLICATION_LIFECYCLE_ARCHITECTURE.md) · [Windows troubleshooting](WINDOWS_BACKGROUND_OPERATION_TROUBLESHOOTING.md)

### Performance and reliability audit verification

With 100,000 history rows and 10,000 library rows, the packaged first history page measured 48.96 ms before and 7.42 ms after at the median. The largest main event-loop interval during the verified backup measured 752.90 ms before and 89.80 ms after. Old portable v1 backups remain readable. The history sort and backup frame integrity regression tests passed. Electron recovered a crashed visible renderer once, kept a hidden crash in the tray, and exported a redacted diagnostic. The desktop test run reported 54 passes, six conditional skips and zero flaky results. Long-running and cross-environment gates remain open. [Final acceptance report](FINAL_RELIABILITY_ACCEPTANCE_REPORT.md)
