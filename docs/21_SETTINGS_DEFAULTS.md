# 21 — Settings and Initial Defaults

Defaults are product decisions selected for the first implementation. Users may change the configurable values.

| Setting | Initial default | Notes |
|---|---|---|
| Language | Detect Windows locale; Arabic if Windows is Arabic, otherwise English | User choice persists |
| Theme | System | Light/Dark/System available |
| Density | Comfortable | Compact optional |
| Motion | Full motion unless OS requests reduced motion | In-app reduce-motion override |
| Launch at Windows startup | Off | Explicit opt-in with effective Windows registration readback |
| Close behavior | Always hide to tray | Exit from the native tray menu |
| Clipboard monitoring | Enabled | User can pause anytime |
| History retention | 30 days | Presets 3/10/15/30/100/custom |
| Consecutive duplicate grouping | Enabled | Group immediate repeats and keep the count internal |
| Recycle Bin retention | 30 days | Configurable; manual permanent delete available |
| PIN length | 6 digits recommended | 4 digits also supported |
| PIN session | 30 minutes from entry | Not sliding/last-use based |
| Backup schedule | Disabled | Manual backup always available |
| Backup contents | Full, including encrypted password data | Separate strong backup passphrase required |
| Quick Save | Disabled | Save As remains primary/default |
| Quick Save directory | Pictures/TAKWED Clipboard Pro | Created on demand |
| Quick Save format | PNG | JPEG/WebP optional |
| Quick Save filename | `TAKWED_YYYY-MM-DD_HH-mm-ss` | Add collision suffix |
| Screenshot display | All connected desktop displays | Click a display or drag a region across displays |
| Screenshot hotkey | Ctrl+Shift+Alt+S | User-editable |
| Quick Paste hotkey | Ctrl+Shift+Space | Configurable in Global shortcuts |
| Win+V replacement | Off | Requires opt-in and successful native hook registration |
| Print Screen replacement | Off | Routes unmodified Print Screen to TAKWED while running. Restore with Replace requires fresh consent. |
| Fallback Quick Paste hotkey | Ctrl+Shift+Space | User-editable |
| Upload provider | BasePic | Release-gate verification required |
| Upload expiry parameter | Not sent | Provider default retention applies |
| Upload history | Metadata + small thumbnail | Full image not duplicated by default |
| OCR | Off/not implemented | Explicitly excluded |
| Automatic blur/redaction | Off/not implemented | Explicitly excluded |
| Cloud sync | Not implemented | Explicitly excluded |
| Telemetry | None | No analytics or usage reporting |

## Per-tool screenshot defaults
Provide separate defaults for Pen, Arrow, Line, Rectangle, Ellipse, Highlighter, Text and Text Stroke. Exact default colors and widths are defined in `config/default-settings.json`; the user can edit them in Settings. New screenshot sessions start from these saved values. Temporary session changes do not silently update global defaults.

## Default editor values
- Pen: brand blue, 4 px, 100% opacity.
- Arrow: brand blue, 4 px, medium arrowhead.
- Line: brand blue, 3 px, solid.
- Rectangle/Ellipse: blue outline 3 px, no fill by default.
- Highlighter: cyan, 18 px, 35% opacity.
- Text: Inter for English, Cairo for Arabic; 24 px; semibold; white; left/right alignment based on text direction.
- Text Stroke: disabled by default; black outline 2 px when enabled.

## Settings UX
Every setting has a title, description, current value, default indicator where useful, and immediate or explicit Save behavior. Use live preview for visual settings. Provide per-section reset and reset-all with confirmation. Do not silently reset the user's settings during update or restore.
