# 37 — Compatibility Matrix

## Supported target for v1
| Area | Target |
|---|---|
| OS | Windows 10 or later; validate exact supported builds against selected Electron release |
| Architecture | x64 first release |
| Electron | Latest supported stable line at implementation; baseline 45.x on 2026-12-02 |
| Display scaling | 100%, 125%, 150%, 175%, 200% |
| Window sizes | Minimum usable window through maximized |
| Themes | Light, Dark, System |
| Languages | en-US/LTR, ar-EG/RTL |
| Storage | Local NTFS and user-selected local/removable backup paths |
| Network | Offline core; internet required only for explicit upload and optional GitHub update checks |

## Compatibility rules
- Do not claim Windows 7/8/8.1 support. Current Electron versions require Windows 10 or later.
- Electron 44+ does not ship 32-bit Windows binaries; do not target ia32.
- Native addon must be compiled/tested for each supported architecture.
- Windows on ARM is not part of v1 unless a full native dependency and hook test matrix is added.
- Remote Desktop and elevated applications may restrict foreground activation; paste fallback must work.
- UAC secure desktop is not a supported paste target.

## Minimum window sizes
Set a tested minimum that keeps the title bar, sidebar navigation and main actions usable. Proposed target: 960×640 logical pixels for the main window; Quick Paste and editor have their own responsive minimums. If the actual window is smaller, switch to compact navigation and stacked panels rather than clipping content.

## QA matrix
At minimum test:
- Windows 10 22H2 x64 (if supported by pinned Electron line).
- Current Windows 11 x64 release and one previous supported release.
- 100% and 150% DPI.
- Arabic and English system locale.
- Standard user account.
- Non-admin app process.
- Standard foreground apps (Notepad, browser, office editor) for paste.
- Remote Desktop as a best-effort compatibility case.

The exact Windows builds must be pinned in the release QA report.
