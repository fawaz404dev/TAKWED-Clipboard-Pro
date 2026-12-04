# 03 — Screen Inventory and Navigation Map

The application must not feel like a tiny utility with only one page. It must provide a complete, coherent set of full screens and focused utility windows. Pages must be implemented as real views, not placeholders.

## Main application screens
| ID | Screen | Purpose | Primary actions |
|---|---|---|---|
| SCR-001 | First-Run Welcome | Introduce product, privacy and setup | Continue, choose language/theme |
| SCR-002 | Setup & Compatibility Wizard | Detect Windows capabilities and native hooks | Run checks, enable Win+V, choose startup behavior |
| SCR-003 | Dashboard | Overview and quick actions | Open History, Library, Capture, Backup |
| SCR-004 | Clipboard History | Browse all captured recent items | Search, filter, preview, paste, save, delete |
| SCR-005 | History Item Detail | Inspect one history item | Copy, paste, edit, save to library, delete |
| SCR-006 | Content Library Overview | Browse categories and recent saved items | Create category/item, search, navigate |
| SCR-007 | Category Tree Manager | Organize nested categories | Create, rename, recolor, reorder, move, duplicate, delete |
| SCR-008 | Category Detail | Browse a category and its subcategories | Add/edit/move/copy items, bulk actions |
| SCR-009 | Add/Edit Content Item | Create or modify a library item | Save, cancel, change type |
| SCR-010 | Favorites | Cross-category favorite collection | Open, paste, move, unfavorite |
| SCR-011 | Global Search | Search history, library and categories | Filter, open, paste, edit |
| SCR-012 | Password Vault | List credential records without exposing passwords | Add, edit metadata, unlock to reveal/copy |
| SCR-013 | Credential Editor | Add/edit username/password metadata | Save, cancel, choose category |
| SCR-014 | PIN Setup & Change | Configure 4/6-digit PIN | Create, confirm, change, destructive reset |
| SCR-015 | Recycle Bin | Recover manually deleted library content | Restore, bulk restore, permanent delete |
| SCR-016 | Backup Center | Manage backup creation and available files | Create, validate, restore, reveal location |
| SCR-017 | Backup Creation Wizard | Configure encrypted backup | Choose scope/location, set passphrase, create |
| SCR-018 | Restore Wizard | Inspect and restore backup | Validate, choose Replace/Merge, restore |
| SCR-019 | Upload History | Review screenshot uploads and links | Copy/open links, delete remote image |
| SCR-020 | Shortcut Center | Manage global hotkeys | Record, edit, clear, resolve conflicts |
| SCR-021 | Notification Center | Review in-app operational notices | Open related item, dismiss, clear |
| SCR-022 | Storage & Data Center | Show local storage usage | Inspect blobs/history, clean caches, open folders |
| SCR-023 | Diagnostics Center | Inspect health without exposing user content | Run checks, export redacted report |
| SCR-024 | Updates Center | Check and install GitHub releases | Check, view release notes, download/install |
| SCR-025 | Help & Troubleshooting | Explain workflows and solve common problems | Search help, open diagnostics |
| SCR-026 | About TAKWED | Product and developer information | Open website/email/GitHub |
| SCR-027 | Third-Party Licenses | Show dependency and font notices | Search/copy license text |
| SCR-028 | Settings Hub | Organized entry point to settings | Navigate settings sections |
| SCR-029 | Settings — General | Startup, tray, close behavior and defaults | Toggle and save |
| SCR-030 | Settings — Appearance | Themes, density, animations, visual preferences | Change theme and motion settings |
| SCR-031 | Settings — Language & Region | English/Arabic and locale formatting | Change language and date/number format |
| SCR-032 | Settings — Clipboard | Capture behavior and exclusions | Pause, resume, exclude apps |
| SCR-033 | Settings — History Retention | Set expiry and cleanup behavior | Choose 3/10/15/30/100/custom days |
| SCR-034 | Settings — Shortcuts | Configure function/category shortcuts | Record and validate |
| SCR-035 | Settings — Password Security | PIN session and vault controls | Lock, change PIN, reset vault |
| SCR-036 | Settings — Backup | Default backup behavior and paths | Choose path, schedule, retention |
| SCR-037 | Settings — Recycle Bin | Set recycle retention | Choose duration, empty bin |
| SCR-038 | Settings — Screen Capture | Capture behavior and hotkey | Set hotkey and capture preferences |
| SCR-039 | Settings — Editor Defaults | Configure defaults for each annotation tool | Set colors, widths, fonts, stroke |
| SCR-040 | Settings — Save & Export | Save formats, Quick Save path and naming | Enable/disable Quick Save, choose path |
| SCR-041 | Settings — Upload Provider | BasePic integration status and privacy | Test connection, view limits/terms, disable |
| SCR-042 | Settings — Notifications | Toast and system notification preferences | Configure categories |
| SCR-043 | Settings — Privacy | Pause capture, exclusions and data controls | Manage exclusions and privacy options |
| SCR-044 | Settings — Advanced | diagnostics, database health, developer controls | Validate DB, open logs, reset preferences |

## Separate utility windows and overlays
| ID | Window | Purpose |
|---|---|---|
| WIN-001 | Quick Paste Popup | Keyboard-first history/library popup |
| WIN-002 | Screenshot Selection Overlay | Region selection across connected displays and one-click capture of any display |
| WIN-003 | Screenshot Editor | Full annotation workspace |
| WIN-004 | PIN Unlock Dialog | Secure PIN entry |
| WIN-005 | Password Reveal Sheet | Reveal/copy a protected password after unlock |
| WIN-006 | Global Command Palette | Search/navigation/actions inside main app |
| WIN-007 | Toast/Notification Surface | Success, warning, error and progress feedback |
| WIN-008 | Custom Context Menu | Item/category-specific actions |
| WIN-009 | Native File Dialog Flows | Save As, backup import/export and folder selection |

## Dialogs and focused flows
- Delete confirmation with undo where available.
- Permanent delete confirmation.
- Empty Recycle Bin confirmation.
- Move/copy destination picker.
- Category conflict resolver.
- Shortcut conflict dialog.
- Win+V hook unavailable/permission/compatibility dialog.
- Clipboard capture paused indicator.
- Clipboard item too large/unsupported notification.
- Backup passphrase creation and confirmation.
- Backup passphrase mismatch and invalid backup error.
- Restore conflict preview and rollback status.
- PIN reset destructive warning.
- Upload privacy notice, upload progress, upload success and provider failure.
- Print error dialog.
- Save failure/permission/storage-full dialog.
- Update available/download/install/failure dialog.
- Database integrity/recovery dialog.
- Unsupported Windows build warning.

## Navigation model
- Main sidebar groups: Overview; Clipboard; Library; Secure; Capture & Share; System; Settings.
- Header: breadcrumb, global search/command palette, language/theme controls where appropriate, notification center, window controls.
- Main content region: page title, short description, primary action, filters and content.
- Secondary panels may be used for detail/preview, but must not make the main layout cramped.
- Sidebar moves to the opposite physical side in RTL. The header and title-bar control group use logical inline-start/inline-end placement.

## Responsive behavior
- Wide desktop: full sidebar + main content + optional preview panel.
- Medium window: collapsible sidebar and overlay preview.
- Narrow window: compact navigation drawer, single-column cards and stacked tool panels.
- No horizontal overflow at supported minimum window size. Data tables transform to cards or horizontally scroll only where semantically appropriate.
