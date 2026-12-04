# 43 — Window, Tray and Popup Specification

## Main window
- Custom frameless chrome only after title-bar POC passes.
- Minimum size target 960×640 logical pixels.
- Resizable and maximizable.
- Custom title bar includes product mark/name, page title/breadcrumb where useful, optional global search, notification access and window controls.
- Window control group moves to logical inline-end in RTL/LTR.
- Drag region must not overlap buttons, inputs or text selection zones.

## Minimize, close and tray behavior
- Minimize sends the window to taskbar.
- X and ordinary native close always hide the main window to the tray so background services can continue.
- A left click restores the workspace. The native tray menu provides Open, Quick Paste, Capture Screenshot, Settings, Pause/Resume Capture, Lock Password Vault, the effective Start with Windows switch and Exit.
- Exit fully unregisters hooks, stops listeners, flushes DB and closes windows.
- Tray icon uses the approved app icon; do not use the rejected circular design.

## Quick Paste window
- Utility window, always-on-top only while visible.
- Opened by Win+V/fallback hotkey.
- Keyboard-first, fast and compact but visually rich.
- Must restore prior foreground window after selection.
- Escape closes and restores focus.
- Clicking outside closes only if safe; do not close while a password confirmation or destructive dialog is active.
- Avoid stealing keyboard focus from the search field when opened.
- On each new opening, center in the work area nearest the pointer. Re-evaluate the bounds when display geometry changes.
- Global category shortcuts start in the selected category. Main-window entry opens history with clipboard-only behavior. Repeated activation brings the same session forward. Closing clears the active search, pending action and focused item.
- Protected copy and paste use the existing vault session and a PIN dialog when locked. Outside focus invalidates automatic targeting while the dialog stays available.
- Keep a visible Ctrl+V instruction when automatic dispatch is unavailable and the clipboard still contains the selected value.

## Screenshot overlay
- Fullscreen overlay per connected display, with one shared selection session.
- Transparent/frameless/topmost.
- Captured screen image is displayed beneath selection overlay.
- No window source list or multi-display picker.

## Editor window
- Dedicated large workspace; may be opened as a separate BrowserWindow or route based on implementation quality.
- Must preserve editor session if the user switches to another app or changes locale/theme.
- Close with unsaved annotation state requires confirmation.

## Window state persistence
Remember main window size/position/maximized state when valid. Clamp restored bounds to current available work area after monitor/DPI changes. Never restore a window fully off-screen.
