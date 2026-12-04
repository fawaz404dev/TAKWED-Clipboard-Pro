# 04 — Screen and Dialog Specifications

This document describes the visible structure and behavior of the major screens. All screen IDs refer to `docs/03_SCREEN_INVENTORY.md`.

## SCR-003 Dashboard
**Layout:** branded greeting/header; quick-action strip; metric cards; recent clipboard timeline; favorite/pinned content; category shortcuts; recent screenshots/uploads; system health panel.
**Metrics:** history item count, library item count, category count, favorites, screenshots captured, uploads completed, local storage used. All metrics are local database facts, not fabricated.
**Interactions:** metric cards navigate to filtered views; quick actions open capture, add content, backup, search and Quick Paste; recent rows have hover actions for copy/paste/save/delete. Use count-up animation only when reduced motion is off and only on first entry.
**States:** first-run empty dashboard with guided actions; normal; database recovering; capture paused; background monitoring unavailable; backup warning; storage warning.

## SCR-004 Clipboard History
**Layout:** page title + capture status; search field; type filters; date/source filters; sort control; list/grid toggle; virtualized item list; optional preview panel.
**Rows:** type icon, safe preview, app source, copied time, relevant pin/favorite state and contextual action menu.
**Interactions:** single click selects; double click or Enter opens preview; paste action; save-to-library destination picker; edit-before-paste; plain-text paste; multi-select with bulk toolbar; delete with undo toast.
**Rules:** newest first; only consecutive duplicates are grouped; old non-consecutive record remains. Password records remain masked and require PIN.

## SCR-006 Library Overview / SCR-008 Category Detail
**Layout:** category tree/navigation rail; breadcrumbs; item search; sort; view mode; item grid/list; detail preview panel.
**Interactions:** create category/subcategory, create item manually, drag/drop, duplicate, move, copy, favorite, pin, bulk select, rename and delete. A copy operation creates a new independent record. Drag/drop must show a destination highlight and reject cycles.
**Empty states:** no categories, empty category, no search results, filtered empty state. Provide useful next actions, not decorative dead ends.

## SCR-007 Category Tree Manager
Show a nested tree with expand/collapse, icon/color, item count and contextual actions. Support keyboard tree navigation. Reorder via drag/drop and accessible move up/down actions. Category deletion must preview content consequences and require explicit destination or recycle choice.

## SCR-009 Add/Edit Content Item
Use a type-aware form. Fields vary by type: title; body; URL; code language label (optional manual metadata); image preview; username; protected password input. Password fields must not appear in browser autocomplete or logs. Validate URLs and show a safe preview. Save must be transactional and show field-level errors.

## SCR-012 Password Vault
Show service/title, username, optional URL, category, last updated and masked password indicator. Password value is never present in the normal page DOM until PIN authorization. Username copy may be available without PIN; password reveal/copy/paste always requires PIN. Provide Add Credential, Search by metadata, category filter and Lock Now.

## SCR-014 PIN Setup & Change
Four- or six-digit keypad/input with numeric-only validation, paste disabled, no browser password manager, confirmation entry and clear error states. Change PIN requires current PIN. Reset is destructive: explain that all local password entries will be erased and cannot be recovered by the reset process. If backups exist, explain that a separate backup restore can recover backup contents only with the backup passphrase.

## SCR-016 Backup Center
Show last backup time, backup directory, backup list, integrity state, file size, whether password data is included and backup format version. Primary actions: Create Backup, Restore Backup, Validate Backup, Open Folder. Scheduled backups are optional and off until configured.

## SCR-017 Backup Creation Wizard
Step 1: choose full backup (default) or permitted selective scope. Step 2: confirm password data inclusion (default included). Step 3: choose destination. Step 4: create and confirm a strong backup passphrase. Step 5: create encrypted backup with progress/cancel. Step 6: validate and show success with file path, size and checksum. Never display the passphrase again after confirmation.

## SCR-018 Restore Wizard
Select file → inspect header/version/checksum → request backup passphrase → preview entities and counts → choose Replace or Merge → create rollback snapshot → restore with progress → verify DB and blobs → report success or rollback. Merge must not silently overwrite IDs or user edits.

## SCR-015 Recycle Bin
List deleted item/category, original path, deleted date and expiry countdown. Filters by entity type and date. Restore one/many; category restore preserves its subtree. Conflicts require rename, alternate destination or cancel. Permanent deletion and empty-bin operations require confirmation.

## SCR-020 Shortcut Center
Group shortcuts by function, category and system. Each row shows action name, current chord, enabled state and conflict status. Recording mode captures only the intended chord and suspends existing shortcut actions. Win+V status is shown separately with native-hook test result and fallback configuration.

## SCR-038/039 Screen Capture Settings and Editor Defaults
Provide separate cards/tabs per tool: Pen, Arrow, Line, Rectangle, Ellipse, Highlighter, Text and Text Stroke. Show live canvas preview. Each property is explicit and independent. Provide per-tool reset and reset-all. New screenshot sessions use these saved defaults, not values from the previous editing session.

## WIN-001 Quick Paste Popup
A compact but rich window with search at top, tabs/segmented navigation, recent history list, categories/library browser, preview pane and contextual actions. It must be keyboard-first. It should open near a useful screen position without covering the caret/target field when feasible. Closing the popup returns focus to the prior foreground app.

## WIN-002 Screenshot Selection Overlay
Snapshot connected displays before showing dimmed overlays. A drag exceeding the configured threshold selects a region across display boundaries. A click captures the display receiving the click. Show a crosshair, selection border and physical dimensions. Esc dismisses every overlay. Enter confirms the region or captures the focused display.

## WIN-003 Screenshot Editor
Top action bar: Copy, Save As, Print, Upload. Tool rail: Select, Pen, Arrow, Line, Rectangle, Ellipse, Highlighter, Text. Contextual properties panel changes with the selected tool/object. Canvas supports zoom-to-fit and pixel-accurate rendering. A layers/order panel may be shown when useful. The editor must preserve image quality and not distort the original capture.

## Dialog and toast behavior
- Success toast: concise, animated icon state, optional next action.
- Error toast: explain what failed and provide retry/details where possible.
- Destructive dialog: clear consequence, safe cancel default, explicit confirmation.
- Progress dialog: meaningful progress only; if unknown, use indeterminate state rather than fabricated percentages.
- No dialog may contain clipboard contents, passwords or PINs in diagnostics.

## Additional page specifications

### SCR-001 First-Run Welcome
Show approved app icon and full logo, short product promise, three privacy principles (local-first, no telemetry, no cloud sync), and Continue. Do not overwhelm users with a marketing carousel. The page should still feel branded and animated. Language/theme choices are available immediately.

### SCR-002 Setup & Compatibility Wizard
Run checks for Windows version, architecture, writable app-data directory, database initialization, native clipboard listener, Win+V hook and fallback shortcut. Show each result with status, explanation and next action. Do not block the entire app if Win+V fails; enable fallback and explain. Ask for launch-at-startup consent. Ask whether to enable clipboard monitoring. Provide a preview of Quick Paste and a link to privacy settings.

### SCR-005 History Item Detail
Show full content preview according to type, source app/time metadata, and expiry. For images show a zoomable preview. For links show domain and safe open action. For code show monospaced view and copy. Actions: Paste, Copy, Save to Library, Edit before Paste, Paste as Plain Text, Delete. Sensitive items use masked preview.

### SCR-010 Favorites
Show favorite items grouped by category or content type, with search and sort. Unfavorite is a reversible action and must not delete the original. Provide quick paste and open-in-category actions.

### SCR-011 Global Search
Search box with keyboard shortcut, recent searches (local only), scope selector (All/History/Library), type filters and category filters. Results show source/type and safe preview. Password values are never searched. Search results are virtualized and support keyboard selection.

### SCR-019 Upload History
Show thumbnail, upload date, size, provider status, share URL and direct URL. Provide copy/open actions and remote delete. Distinguish “Remove local history record” from “Delete remote image”. A missing delete key or failed provider response must not be represented as successful remote deletion.

### SCR-021 Notification Center
Group notifications by Today/Older. Each item has type icon, localized title, short message and action if available. Dismiss one/all. Do not store clipboard content in notification messages. Notifications should be useful but not noisy.

### SCR-022 Storage & Data Center
Show total app data size, database size, image blob size, cache size, history size and backup destination info. Actions: open data folder, clear safe cache, validate database, review large images, clean expired history. Never offer a “free space” action that deletes permanent library data without explicit selection.

### SCR-023 Diagnostics Center
Show health cards for database, clipboard listener, Win+V hook, shortcut registration, disk space, backup status and upload provider connectivity. Run tests manually. Export redacted diagnostics after preview. Do not expose secrets or clipboard content.

### SCR-024 Updates Center
Show installed version, latest available version (when checked), release date, release notes, download progress and verification status. Buttons: Check for Updates, View Release, Download, Install on Restart. Update checks are optional and do not transmit user content. Never install an unverified artifact.

### SCR-025 Help & Troubleshooting
Provide searchable topic groups: Clipboard, Quick Paste, Categories, Password Vault, Backup, Screenshot, Upload, Shortcuts, RTL/Language, Updates and Privacy. Each topic should include symptoms, causes and safe steps. Include a “Run Diagnostics” action where relevant.

### SCR-026 About TAKWED
Show full logo, product name/version, developer, official website, support email, phone, WhatsApp, founder/CEO, founding year, office address, GitHub account/repository, GPL-3.0-only and trademark policy. Links must be clickable and URLs/email isolated LTR in Arabic. Include a privacy summary: local-first, no cloud sync, no telemetry, optional explicit image upload.

### SCR-027 Third-Party Licenses
Searchable list of runtime dependencies, development dependencies, bundled fonts and assets. Each row shows name, version, license, source and a View License action. Include full text for licenses required to be redistributed. The list must be generated from actual package lock and asset inventory at release, not copied from the planning table.

### SCR-028 Settings Hub
Present grouped setting cards with short descriptions, current status and a clear path into each dedicated page. Search settings. Provide Reset All only with an impact preview and confirmation.

### SCR-029 General Settings
Show the effective Windows startup switch and explain close-to-tray behavior. Login starts hidden. X and Alt+F4 hide the workspace. Normal Exit is available in the tray menu, with confirmation if editor or backup work is active. A manual second launch restores the primary workspace. Ordinary use requires standard user privileges.

### SCR-030 Appearance Settings
Theme selector (Light/Dark/System), density (Comfortable/Compact), motion (System/Full/Reduced), optional UI scale where supported, accent preference only if it does not break brand consistency. Show live preview of buttons, cards, menus and selected states. Do not let users select inaccessible arbitrary colors for core semantic tokens.

### SCR-031 Language & Region Settings
Select English (US) or Arabic (Egypt). Show direction preview. Persist locale. Format date/time and numbers with locale. The page itself must reflow immediately after selection and preserve its scroll/focus state.

### SCR-032 Clipboard Settings
Controls: monitoring on/off, pause/resume, pause while excluded apps are foreground, excluded app list, max text/image sizes, optional sensitive-preview masking heuristic and its limitations. Show live listener status and last event time without displaying the copied content.

### SCR-033 History Retention Settings
Presets 3/10/15/30/100 days plus custom days. Show estimated affected count before changing retention. Explain that expiration deletes history records only and does not delete permanent library copies. Provide “Clean expired now”.

### SCR-034 Shortcut Settings
Dedicated shortcut list grouped by function/category. Include Quick Paste Win+V status, fallback hotkey, screenshot hotkey, open main window, pause/resume capture, lock vault, and category shortcuts. Show conflicts and OS reservation errors.

### SCR-035 Password Security Settings
Show vault configured/locked/unlocked status, PIN length, remaining session time, lock now, change PIN and reset vault. Reset flow must show exact consequence. Do not display PIN or secret key metadata.

### SCR-036 Backup Settings
Choose default backup directory, schedule toggle (off initially), schedule frequency/time if enabled, include passwords (on by default), backup passphrase policy and retention count for scheduled backups. Show last successful backup and validation status.

### SCR-037 Recycle Bin Settings
Choose retention days, default 30. Show estimated items that would expire after changing retention. Provide Empty Recycle Bin with explicit confirmation.

### SCR-038 Screen Capture Settings
Configure the capture hotkey, overlay dimming, selection border color, selection threshold and whether the editor opens immediately (default yes). The click and drag gestures select the display or region directly on the desktop.

### SCR-039 Editor Defaults
Separate tool panels for Pen, Arrow, Line, Rectangle, Ellipse, Highlighter, Text and Text Stroke. Each has a live preview, color picker, width/opacity controls and type-specific options. Per-tool reset and Reset All. A new screenshot starts with these defaults.

### SCR-040 Save & Export Settings
Choose default Save As format (PNG), quality for lossy formats, default filename prefix, optional Quick Save toggle (off), Quick Save folder (default Pictures/TAKWED Clipboard Pro), and collision behavior. Save As always remains available.

### SCR-041 Upload Provider Settings
Show BasePic provider status, endpoint, current documented image API size limit, last test result and privacy summary. Buttons: Test Connection, Open Terms, Open Privacy Policy, Disable Upload. Do not show a fabricated remaining quota. Do not allow provider selection in v1.

### SCR-042 Notification Settings
Configure in-app toast categories, system notifications, sound (off by default), duration and quiet hours if desired. Security and destructive-operation warnings cannot be silently disabled.

### SCR-043 Privacy Settings
Show no-cloud-sync/no-telemetry statement, pause capture, excluded apps, preview masking, upload consent and data deletion controls. Provide an export/delete-data explanation. Do not imply that BasePic is part of local-only storage.

### SCR-044 Advanced Settings
Show database schema version, app-data directory, log directory, native hook status, safe cache cleanup, DB integrity check and reset preferences. Developer diagnostics should be behind an explicit advanced section; no unsafe raw SQL console.

## Context menus
Context menus vary by entity type. History: Copy, Paste, Paste Plain Text, Edit Before Paste, Save to Library, Delete. Library: Open, Copy, Paste, Edit, Duplicate, Move, Favorite, Pin, Delete. Category: Open, New Subcategory, Rename, Change Icon/Color, Duplicate, Move, Delete. Credential: Copy Username, Reveal Password, Copy Password, Edit Metadata, Delete; password actions require PIN.

## Dialog requirements
Every dialog must define: purpose, title, body, primary action, secondary action, safe default, keyboard behavior, focus restoration, RTL alignment, Light/Dark styling, loading state and error state. Do not use native browser `alert()` or `confirm()`.
