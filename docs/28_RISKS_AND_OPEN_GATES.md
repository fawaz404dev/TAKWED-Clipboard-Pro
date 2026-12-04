# 28 — Risks, Assumptions and Release Gates

## High-priority risks
### Windows login and shell verification
Startup registration and the installed command can be exercised without disrupting the current session. A real Windows sign-out/sign-in and broader Windows build coverage remain separate release checks. [Windows startup and tray](APPLICATION_LIFECYCLE_ARCHITECTURE.md) · [Windows troubleshooting](WINDOWS_BACKGROUND_OPERATION_TROUBLESHOOTING.md)

### R-01 Win+V is reserved by Windows
**Risk:** Electron `globalShortcut` and `RegisterHotKey` may not claim Win+V because Windows reserves Win-key combinations.  
**Mitigation:** Opt-in low-level keyboard hook, exact-chord-only handling, deterministic release and an independent fallback shortcut.  
**Gate:** Verify physical input and suppression across supported Windows builds and keyboard layouts. Windows can silently remove a timed-out low-level hook, so registration status reflects the last successful registration. [Microsoft low-level keyboard hook documentation](https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelkeyboardproc)

### R-11 Print Screen replacement
**Risk:** Print Screen delivery depends on the input desktop, keyboard firmware and other Windows hooks.  
**Mitigation:** Share the dedicated low-level hook, use the Windows `VK_SNAPSHOT` code, consume accepted key events, and retain the independently configurable screenshot shortcut.  
**Gate:** Confirm physical Print Screen and Fn variants on supported Windows builds and with the system Snipping Tool shortcut enabled and disabled. [Microsoft Print Screen interception example](https://devblogs.microsoft.com/oldnewthing/20131216-00/?p=2373)

**Recovery for R-01 and R-11:** Registration failures after unlock/resume trigger up to three retries for saved replacements. The Settings repair action reinstalls both enabled replacements. A competing hook earlier in the chain can prevent delivery, and a session outside the current input desktop can use its own policy. Record results for competing third-party capture utilities, remoting, and secure desktops separately from regular desktop results. [Windows hook desktop scope](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowshookexw)

### R-02 Foreground focus/paste is restricted
**Risk:** Windows may deny `SetForegroundWindow` or input injection in certain contexts.  
**Mitigation:** Save target HWND, hide popup before focus restore, send Ctrl+V only when allowed, fallback to clipboard + instruction.  
**Gate:** Test standard, elevated, UWP, remote desktop and secure desktop contexts; never elevate app just to paste.

### R-03 Password backup vs forgotten PIN
**Risk:** User requires passwords in backups and also requires forgotten PIN reset to destroy local passwords.  
**Decision:** Separate backup passphrase and explicit restore; local PIN reset is destructive and not recoverable through PIN reset. A separately encrypted backup can be restored only with its own passphrase.  

**Backup audit evidence:** A password and library item transferred to a second profile under the same Windows account with a new PIN. Regression probes reproduced an inconsistent vault key and snapshot during concurrent IPC, an empty-vault restore blocked by the UI, missing Quick Save folder settings, and a published backup reported as failed. Keep cross-account transfer, replacement rollback and interruption recovery open. See the [Backup and restore](16_BACKUP_RESTORE.md).

**2026-12-03 verification:** The retry prevented publication after a vault-session change, restored a configured empty vault, reported a validated backup correctly under a SQLite history-write lock, removed an untracked image after a failed restore, and handled available and missing local Quick Save directories. The new cases use isolated profiles. Cross-account recovery, post-commit rollback and interruption remain open.
**Gate:** Security review and cross-device restore test.

### R-04 Clipboard auto-capture can capture copied passwords as ordinary text
**Risk:** Windows clipboard formats do not reliably identify a password field.  
**Mitigation:** Pause capture, excluded apps, optional preview masking heuristics and onboarding explanation. Manual password-vault entries are PIN-protected. Never claim perfect auto-detection.

### R-05 BasePic policy/limits may change
**Risk:** Free hosting may change quotas, API, terms, retention or privacy. Developer docs and Terms have shown quota discrepancies.  
**Mitigation:** Provider adapter, strict no-expiry-parameter behavior, use conservative limits, release-gate recheck, no hidden fallback.  
**Gate:** Live API/terms/privacy check before every release.

### R-06 BasePic uploads are link-accessible
**Risk:** Anyone with the link can view uploaded image; provider records upload metadata.  
**Mitigation:** First-upload privacy notice, explicit click only, local metadata stripping, no secrets/confidential screenshots.  
**Gate:** Privacy copy reviewed.

### R-07 Native module build complexity
**Risk:** C++ Node-API addon can fail across Electron/Node versions or packaging.  
**Mitigation:** N-API, isolated module, Windows CI, exact Electron rebuild and packaged tests.  
**Gate:** Native build and clean install test on Windows.

### R-08 Custom title bar can break Windows behavior
**Risk:** Frameless window can lose Snap Layout, resize and system menu behavior.  
**Mitigation:** Native hit-test integration and dedicated QA.  
**Gate:** Snap Layout and resize acceptance on Windows 11.

### R-09 Font redistribution and shaping
**Risk:** Font licenses and Arabic shaping/Text Stroke may vary.  
**Mitigation:** Bundle unmodified licensed fonts with license files; test Arabic/mixed scripts on Fabric canvas.  
**Gate:** Font license and rendering QA.

### R-10 Electron attack surface
**Risk:** Renderer XSS can become native compromise if privileged APIs are exposed.  
**Mitigation:** Sandbox, context isolation, no node integration, restrictive CSP, validated IPC and no remote code.  
**Gate:** Security checklist and IPC abuse tests.

## Assistant-selected defaults
- History retention: 30 days.
- Recycle Bin retention: 30 days.
- Default theme: System.
- First-run language: detect Windows; Arabic if Arabic system locale, otherwise English.
- PIN recommendation/default: 6 digits; 4 digits supported.
- Quick Save: off.
- Quick Save path: Pictures/TAKWED Clipboard Pro.
- Quick Save format: PNG.
- Backup schedule: off.
- Upload history: metadata + small thumbnail, not full duplicate.
- Screenshot capture: all Windows desktop displays, with native-pixel selection and a bounded editor output.
- Default screenshot hotkey: Ctrl+Shift+Alt+S.
- Quick Paste fallback: Ctrl+Shift+Space.

These defaults are implementation decisions, not additional user-confirmed choices. Keep them configurable where specified.

## Open gates that require evidence, not a user meeting
1. Verify Win+V interception and fallback behavior.
2. Verify custom title bar Snap Layout support.
3. Verify BasePic API/terms/privacy/quotas before release.
4. Verify font licenses and bundle notices.
5. Verify exact supported Windows builds for Electron version selected at implementation time.
6. Verify all native dependencies build and package reproducibly.
7. Perform security review of password vault and backup encryption.

No open gate may be silently marked complete.

## Evidence from 2026-12-02

- **R-01.** The exact-chord hook built and registered/unregistered on Windows 11 Pro x64 build 26300.10075. The manual POC produced no observed physical Win+V event during the test window. The preview uses Ctrl+Shift+Space by default.
- **R-02.** The foreground fixture failed to retain foreground focus before the popup in the controlled automation. The native flow checks the intended foreground window before sending Ctrl+V and keeps a manual-paste fallback. Office, browsers, elevated processes, remote sessions and Windows 10 remain open.
- **R-03.** A separate passphrase protected an authenticated backup containing a synthetic credential. Same-user Windows restore with a new PIN passed. Independent security review and cross-user/cross-machine verification remain open.
- **R-05 and R-06.** The developer docs and Terms state 1,000 uploads or edits per hour, 10,000 per day and 20 GB/day per IP, subject to change. Raw image requests support up to 50 MB. The privacy policy describes collection of upload metadata and link access. A synthetic 16×16 PNG uploaded without an expiry field, both returned HTTPS links responded, and the provider accepted deletion. Recheck before public release. [API](https://basepic.com/developers) · [Terms](https://basepic.com/terms) · [Privacy](https://basepic.com/privacy)
- **R-07.** Electron 45.5.0 and its x64 native dependencies built on the local host. The NSIS build is unsigned. The artifact workflow supports preparation with read-only repository permissions.
- **R-08.** The titlebar control group moved sides under live English/Arabic switching. Native Snap Layout and system-menu parity remain open.
- **R-09.** All ten requested font families and their upstream OFL notices are bundled. Arabic workspace visuals and mixed Arabic/English text with an outline were reviewed in the editor. The full font and diacritic matrix remains open.
- **R-10.** Chromium sandboxing and context isolation were inspected through the running Electron application. Dedicated IPC abuse tests, full threat review and large-data profiling remain open.

### Settings audit follow-up

- A competing Windows process held a shortcut using `RegisterHotKey`. The recorder reported the conflict and preserved its previous native binding and saved preference. When a default is occupied, Settings shows the saved chord as inactive and allows a new recording.
- Windows rejected foreground ownership for the automated physical-key fixture. A separate Windows input check opened Quick Paste using an app-owned chord. Physical activation of the other functions and Win+V suppression remain open.
- The Windows layout run covered four logical window sizes at 125% scaling. Additional Windows DPI settings, supported OS builds, actual Windows login startup, and screen-reader testing remain open. [Settings behavior](21_SETTINGS_DEFAULTS.md)
- **Screenshot editor.** The editor audit exercised mixed Arabic/English Text Stroke, native-resolution export, and BasePic upload with automatic and manual clipboard readback on Windows. Physical print output, additional Windows DPI settings and sustained-session profiling remain open. [Screenshot capture and editor](17_SCREEN_CAPTURE_EDITOR.md)
- The unsigned x64 Settings installer passed clean installation, installed-app smoke testing and uninstall in a temporary directory. Effective startup approval used a controlled fixture. Windows sign-in, the physical scaling matrix and assistive technology remain open. [Settings behavior](21_SETTINGS_DEFAULTS.md)
- **Shared interface.** Title-only edits preserve original long records in SQLite and destructive confirmation survives database contention. Quick Paste keeps stable row IDs and checks its active Windows target and clipboard sequence before sending keys. The guarded Windows focus fixture stopped before sending paste because another process held foreground focus. Cross-app paste, tray, Snap Layout and assistive-technology checks remain open. [Acceptance criteria](25_ACCEPTANCE_CRITERIA.md)
- **Quick Paste.** A standalone Windows Forms receiver accepted the exact synthetic text after the Windows desktop activated the custom chord. The native bridge checked the focused child and clipboard ownership. Real clipboard fallback and PIN-authorized writes passed. Win+V takeover, elevated and RDP targets, full rich/image delivery, other Windows builds, physical DPI changes and screen-reader verification remain open. [Quick Paste behavior](43_WINDOW_TRAY_POPUP_SPEC.md)
- **Protected username paste.** The Windows Forms receiver accepted the exact synthetic username while the vault was locked. The guarded clipboard fallback also passed and password paste still required PIN authorization. [Quick Paste behavior](43_WINDOW_TRAY_POPUP_SPEC.md)
- **Multi-display capture.** Windows E2E exercised four physical displays at 100% and 125% including portrait, negative origins and vertical offsets. Controlled tile fixtures verified cross-display pixel alignment, alpha gaps, capture failure and software-driven topology invalidation. Physical hot-plug, remaining DPI values, HDR, RDP and protected-content behavior remain open. [Multi-display capture](17_SCREEN_CAPTURE_EDITOR.md)
- **Shared toolbar.** Electron verified both locales and both themes across the workspace and compact popup. Keyboard behavior and accessibility roles were checked through the renderer. Narrator and a physical DPI sweep remain open. [Layout and localization](09_LOCALIZATION_RTL_LTR.md)
- **Password Vault.** Windows Electron verified the themed reveal dialog in English/light and Arabic/dark, plus the Hide button, Escape and deadline dismissal with synthetic entries. Clipboard outcomes use synthetic I/O fixtures. Physical Windows restart, Narrator and cross-device restore remain open. [Password vault security](15_PASSWORD_VAULT_SECURITY.md)

## Evidence from 2026-12-03

- **R-01.** The opt-in hook built for Electron 45.5.0 and registered and unregistered on Windows 11 Pro x64 build 26300. Application tests exercised settings persistence, failure rollback, callback-driven popup launch, and suspension and resumption. Actual physical-chord suppression, Windows Start-menu behavior on Win release, and coexistence with other Win shortcuts remain open.
- **R-11.** A lower hook observed Windows key events only when Print Screen was disabled, paused, modified or TAKWED had quit. The enabled unmodified key delivered exactly one event through the actual Windows hook and opened TAKWED's overlay, including after restart with the main window hidden. The test sent marked synthetic events and used synthetic display pixels. Physical hardware and the supported-build matrix remain open.

### Performance and recovery gates

- **SQLite and main-process responsiveness.** The large packaged backup's maximum main event-loop interval fell from 752.90 ms to 89.80 ms. Large live commits, restore validation and retention still run in the main process. Exercise low-disk and interrupted-write scenarios and profile a representative large image archive. [Database audit](DATABASE_PERFORMANCE_AND_INTEGRITY_AUDIT.md)
- **Resource lifetime and OS coverage.** Abrupt renderer termination and recovery were exercised on Windows 11. An overnight mixed workload, Windows 10, physical suspend/resume, login, display hot-plug, elevated and remote targets remain open. [Stress report](STRESS_TEST_REPORT.md)

## Evidence from 2026-12-04

- **Public publisher verification.** The local test build validates Authenticode signing, trusted timestamping, and signed NSIS installation. Windows reports that the self-signed publisher chain ends in an untrusted root. A trusted production publisher identity and a verified signed production artifact remain open. [Installer signing](44_INSTALLER_STARTUP_UPDATES.md)
