# 07 — Visual Design System

## Brand personality
Modern, technical, energetic, organized, confident and premium. The interface should feel custom-designed for TAKWED Clipboard Pro rather than a generic Electron dashboard.

## Brand palette
Core colors extracted from the approved product logo:
- Primary Electric Blue: `#087AF4`
- Deep Navy: `#061932`
- Electric Cyan: `#10CEFC`
- Vibrant Orange: `#FD9705`
- Royal Violet: `#7D3FEF`
- Emerald Green: `#06B674`

The full token set is in `config/brand-tokens.json`. Use semantic tokens rather than hard-coded hex values in components.

## Contrast-safe usage
- `#087AF4` is the brand blue, but white text on it is below the recommended 4.5:1 small-text target. Use `#0866D6` for primary button fills with white text.
- Cyan and orange are accents with dark text, not small white text.
- Emerald uses a dark foreground or a darker semantic green for text.
- Validate all component states in both themes; do not assume a brand color is accessible on every surface.

## Light theme
- App background: `#F5F8FD`.
- Surface: `#FFFFFF`.
- Secondary surface: `#EDF3FB`.
- Text: `#0A1A33`.
- Muted text: `#61738D`.
- Border: `#DCE5F1`.
- Primary action: `#0866D6`.

## Dark theme
- App background: `#071426`.
- Surface: `#0C1D34`.
- Elevated surface: `#102744`.
- Text: `#F4F8FF`.
- Muted text: `#A7B8CE`.
- Border: `#1B3655`.
- Primary action: `#0866D6`; brand highlight: `#3B96FF` or cyan with dark contrast as appropriate.

## Layout system
- 4 px base spacing scale.
- Main shell uses logical spacing and responsive breakpoints.
- Sidebar target width 248–272 px expanded, 72–80 px compact.
- Header target height 64–72 px.
- Main content max width is page-dependent; data workspaces may use full available width.
- Card padding 16–24 px; use consistent radii and borders.
- Use generous grouping and hierarchy, not empty space for its own sake.

### Workspace sidebar

The sidebar separates workspace, data and files, and app and support routes. Its product header, Quick Paste launcher, and local storage status remain visible while the route list scrolls. A compact rail is available from the header and applies automatically at narrower window widths. Route buttons keep localized names and expose the active page. Arrow keys, Home and End move focus, and Enter activates the focused route.

Windows Electron checks covered the expanded and compact layouts at 1232 × 800 and 820 × 580 in both languages and themes. The regression exercised wheel scrolling, sidebar focus, Quick Paste launch, and capture status. [Arabic workspace](screenshots/arabic-light-library.webp) · [English library](screenshots/library.webp) · [English overview](screenshots/overview.webp)

## Typography
- English and Arabic interface text uses thmanyah sans in weights 300, 400, 500, 700 and 900. Development reads the local original OTF files. The installed app can use an installed face or the font files in its local profile. [Interface font setup](48_DEV_ENVIRONMENT.md)
- Screenshot text tool: five Arabic and five English bundled families (see `assets/fonts/FONT_MANIFEST.md`).
- Typography scale must distinguish page title, section heading, card title, body, metadata, helper text and compact labels.
- Use tabular numerals for counters, timestamps and sizes where helpful.

## Component families
- Buttons: primary, secondary, tertiary, ghost, destructive, icon-only.
- Inputs: text, search, URL, multiline, numeric PIN, password, select, segmented control, switch, slider, date/time where required.
- Navigation: sidebar, breadcrumb, tabs, tree, command palette.
- Data: list row, grid card, table, empty state, skeleton, filter chip, count badge.
- Feedback: toast, inline alert, banner, progress, status pill, tooltip.
- Overlay: dialog, drawer, popover, context menu, dropdown, confirmation sheet.
- Specialized: clipboard item, category card, credential row, screenshot tool button, editor property panel, backup file row.

## Rich but controlled visuals
Use gradients only in brand accents, hero surfaces and selected high-value states. Avoid gradient on every card. Use subtle depth, layered surfaces, restrained glow and crisp borders. The brand orange, violet and green should communicate semantic content types or states, not decorate every section.

## Icons
Base set: Lucide. Consistent 1.75–2 px visual stroke, optical sizing, accessible labels. Custom animated variants are implemented through Motion/SVG. Never rely on icon alone for destructive action or status.

## Density modes
Offer Comfortable and Compact density as an optional setting. Default Comfortable. Both modes preserve hit targets and accessibility.

## Window chrome
Use a custom title bar so the control group and header content can follow logical direction. The close, maximize/restore and minimize controls must move as a group to the logical inline-end (physical right in LTR, physical left in RTL). Preserve resize edges, drag region, Windows system menu and Snap Layout behavior where possible.
