# 35 — Technical References (checked 2026-12-02)

These sources inform implementation decisions. Re-check them when coding because APIs and terms can change.

## Electron
- Electron 45 release: https://www.electronjs.org/blog/electron-45-0
- Electron security: https://www.electronjs.org/docs/latest/tutorial/security
- Electron clipboard API: https://www.electronjs.org/docs/latest/api/clipboard
- Electron globalShortcut: https://www.electronjs.org/docs/latest/api/global-shortcut
- Electron safeStorage: https://www.electronjs.org/docs/latest/api/safe-storage
- Electron desktopCapturer: https://www.electronjs.org/docs/latest/api/desktop-capturer
- Electron release support policy: https://www.electronjs.org/docs/latest/tutorial/electron-timelines
- Electron breaking changes: https://www.electronjs.org/docs/latest/breaking-changes

Key facts used:
- Electron recommends context isolation, sandboxing, restrictive CSP, validation of IPC senders and avoiding remote code in privileged renderers.
- Electron clipboard API is a main-process capability; renderer access is deprecated/removed in current release lines. Use narrow preload APIs only if needed.
- Electron `safeStorage` on Windows uses DPAPI and does not protect against other apps running as the same Windows user. Use asynchronous APIs; synchronous methods are deprecated and scheduled for removal in Electron 46.
- Electron's globalShortcut registration can fail when OS shortcuts are reserved or already taken.
- Electron 45 (released 2026-10-21) bundles Chromium 156 and Node 24.22.0.

## Microsoft Windows
- WM_CLIPBOARDUPDATE: https://learn.microsoft.com/en-us/windows/win32/dataxchg/wm-clipboardupdate
- AddClipboardFormatListener: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-addclipboardformatlistener
- Using the Clipboard: https://learn.microsoft.com/en-us/windows/win32/dataxchg/using-the-clipboard
- RegisterHotKey: https://learn.microsoft.com/en-us/windows/desktop/api/winuser/nf-winuser-registerhotkey
- LowLevelKeyboardProc: https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelkeyboardproc
- SetForegroundWindow: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow
- Windows screen capture: https://learn.microsoft.com/en-us/windows/uwp/audio-video-camera/screen-capture

Key facts used:
- AddClipboardFormatListener posts WM_CLIPBOARDUPDATE when clipboard content changes; Microsoft recommends clipboard format listeners over legacy viewer chains.
- Windows-key shortcuts are reserved by the operating system for RegisterHotKey purposes, supporting the need for a Win+V native-hook proof of concept.
- LowLevelKeyboardProc can suppress an event by returning non-zero but must be fast and use a message loop.
- SetForegroundWindow is restricted by Windows and may fail; app must provide a safe Ctrl+V fallback.

## BasePic
- API documentation: https://basepic.com/developers
- Terms: https://basepic.com/terms
- Privacy: https://basepic.com/privacy
- About: https://basepic.com/about

Key facts used:
- API supports anonymous upload without an API key; current docs describe `page_url` and `image_url`.
- Raw-body image API path supports up to 50 MB; form upload path has a lower 16 MB limit.
- Do not send `expires_in_days` to use provider default retention.
- Terms state limits can change and do not guarantee availability or permanent retention.
- Uploads are link-accessible; privacy policy describes upload IP/file metadata and visit/server statistics.

## UI and animation libraries
- React versions: https://react.dev/versions
- Motion docs: https://motion.dev/docs
- Fabric.js core concepts: https://fabricjs.com/docs/core-concepts/
- Electron Builder: https://www.electron.build/docs/

## Repository
- https://github.com/fawaz404dev/TAKWED-Clipboard-Pro

No API keys, tokens or credentials are required for this handoff.

## Fonts and redistribution
- Google Fonts licensing guide: https://googlefonts.github.io/gf-guide/license-file.html
- SIL Open Font License: https://openfontlicense.org/
- Google Fonts repository family folders: https://github.com/google/fonts/tree/main/ofl

Verify the exact `OFL.txt`/license file and Reserved Font Name metadata for every selected family at the time the binary is bundled.
