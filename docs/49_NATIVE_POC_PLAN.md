# 49 — Native Windows Proof-of-Concept Plan

This is the first engineering milestone and must precede full product implementation.

## POC-A: Clipboard listener
- Create a hidden top-level native listener window on a dedicated thread (use a message-only window only if verified to receive WM_CLIPBOARDUPDATE).
- Register with `AddClipboardFormatListener`.
- Receive `WM_CLIPBOARDUPDATE` after copying text, image, rich text and file payloads.
- Emit only a sequence/event notification to Electron main.
- Read supported formats from Electron main process.
- Confirm file-manager payload is detectable and excluded.
- Confirm listener unregisters on app exit.

## POC-B: Win+V hook
- Install `WH_KEYBOARD_LL` on a dedicated thread.
- Detect only the exact left/right Win + V chord.
- Suppress only that chord when replacement is enabled.
- Do not store or log any other key event.
- Show a test popup and verify Windows Clipboard History does not also open.
- Verify other Win-key shortcuts remain unchanged.
- Verify disable/uninstall restores native Windows behavior.

## POC-C: Focus and paste
- Record foreground HWND before popup.
- Open popup and choose text, URL, rich text and image.
- Write selected payload to clipboard.
- Hide popup, restore foreground and send Ctrl+V.
- Test cases where Windows denies foreground activation; fallback must leave payload on clipboard.

## POC-D: Custom title bar
- Frameless Electron window with drag area and custom controls.
- Controls move to logical inline-end when switching locale.
- Resize edges, maximize, restore, minimize and close work.
- Verify Windows 11 Snap Layout affordance on maximize button.
- Verify RTL titlebar does not reverse non-directional control icons.

## POC-E: Capture coordinates
- Capture primary display only.
- Display transparent overlay.
- One click captures full primary display.
- Drag captures region.
- Verify physical-pixel output at 100/125/150/175/200% scaling.

## Required evidence
Store a dated POC report with Windows build, architecture, Electron version, test machine, pass/fail per test and limitations. Do not mark the feature as supported based on mocked tests.
