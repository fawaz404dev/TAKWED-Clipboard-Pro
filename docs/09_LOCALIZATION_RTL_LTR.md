# 09 — Localization and Bidirectional Layout

## Supported locales
- `en-US`: English, LTR.
- `ar-EG`: Arabic, RTL.

On first run, detect the Windows UI language. If it is Arabic, choose `ar-EG`; otherwise choose `en-US`. If detection is unavailable, use English. Persist the user's explicit selection. The user can switch at any time without restarting.

## Translation architecture
- All visible strings live in locale JSON resources under `locales/`.
- No hard-coded user-facing text in React components, native dialogs, toast definitions or error messages.
- Use stable translation keys, namespaced by feature.
- Use ICU-compatible plural/number/date formatting through the localization layer.
- Translate accessibility labels, tooltips, context menus, validation messages and empty-state actions—not only headings.

## True RTL requirements
Changing to Arabic changes the actual direction of the UI tree:
- Main sidebar moves to the right; content flow and breadcrumbs reverse.
- Header groups and title-bar controls move to logical inline positions.
- Back/forward arrows and navigation animations reverse direction.
- Lists, cards, filters, toolbars, tables and editor property panels reflow.
- Form label/input relationships and helper/error placement follow the direction.
- Menus, popovers and tooltips choose direction-aware alignment.
- Drag/drop insertion indicators follow the tree's logical direction.
- Horizontal progress and step indicators use a consistent direction policy.
- Scrollbars and pane splitters must remain usable and predictable.

## Inherently LTR content
Keep these in explicit `dir="ltr"` or equivalent bidi-isolated containers:
- URLs, email addresses, domain names, IP addresses.
- File paths, command lines, code snippets and environment variables.
- Hotkey notation and technical identifiers where their order matters.
- Version numbers, hashes and repository paths.

Do not globally mirror every icon. Mirror only icons whose meaning is directional (back/forward, chevrons indicating navigation, indent/outdent) and preserve universal symbols such as copy, save, trash, lock, camera and settings.

## Custom title bar
The minimize, maximize/restore and close group must move to logical inline-end: right in LTR and left in RTL. The physical order should preserve the logical sequence and keep Close at the outer inline-end. The title/logo area and drag region must also adapt. Test Snap Layout and resize behavior after the change.

## Motion direction
Page transitions, drawer entry/exit, breadcrumbs and directional affordances must reverse in RTL. Non-directional dialogs, success animations, icon morphs and fades remain non-directional.

## Persistence
Locale change must not reset current route, search query, selected category, selected history item, open dialog or editor state. Persist locale choice in settings.

## QA matrix
Every screen and dialog must be reviewed in both locales and both themes. Automated visual checks should cover key pages. Manual review must verify no clipped Arabic glyphs, reversed punctuation, broken mixed-script URLs or fixed LTR layout fragments.
