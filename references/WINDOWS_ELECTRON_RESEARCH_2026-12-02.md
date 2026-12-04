# Windows and Electron Research Snapshot — 2026-12-02

## Electron baseline
Electron 45.0 was the latest stable release surfaced by the official release page at handoff time. It bundled Chromium 156 and Node.js 24.22.0. Before implementation, verify the newest supported stable patch and current security support.

## Key official references
- Electron 45: https://www.electronjs.org/blog/electron-45-0
- Electron security: https://www.electronjs.org/docs/latest/tutorial/security
- Clipboard: https://www.electronjs.org/docs/latest/api/clipboard
- Global shortcut: https://www.electronjs.org/docs/latest/api/global-shortcut
- safeStorage: https://www.electronjs.org/docs/latest/api/safe-storage
- desktopCapturer: https://www.electronjs.org/docs/latest/api/desktop-capturer
- Windows WM_CLIPBOARDUPDATE: https://learn.microsoft.com/en-us/windows/win32/dataxchg/wm-clipboardupdate
- AddClipboardFormatListener: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-addclipboardformatlistener
- RegisterHotKey: https://learn.microsoft.com/en-us/windows/desktop/api/winuser/nf-winuser-registerhotkey
- LowLevelKeyboardProc: https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelkeyboardproc
- SetForegroundWindow: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow

## Engineering implications
- Use `AddClipboardFormatListener` and `WM_CLIPBOARDUPDATE` for event-driven clipboard notification.
- Win-key combinations are reserved by Windows for `RegisterHotKey`, so Win+V needs a native low-level hook feasibility test; Electron `globalShortcut` is not sufficient evidence.
- Low-level keyboard hook callbacks must return quickly and must not perform database/network/UI work.
- `SetForegroundWindow` can be denied; Quick Paste must provide a safe Ctrl+V fallback.
- Electron security requires context isolation, sandboxing, restrictive CSP, IPC sender validation and no remote code in privileged renderers.
- Electron `safeStorage` on Windows uses DPAPI and does not protect against malware already running as the same Windows user.
- Use asynchronous safeStorage APIs; avoid synchronous methods.
