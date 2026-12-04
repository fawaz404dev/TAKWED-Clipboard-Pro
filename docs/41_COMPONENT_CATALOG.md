# 41 — UI Component Catalog

All components are custom TAKWED components built on accessible primitives. The catalog is a minimum set; additional components may be added when they serve a real workflow and follow the same tokens.

## Buttons
- `ButtonPrimary`: high-value action; blue action fill, clear label, loading/success/error states.
- `ButtonSecondary`: outlined or surface-based secondary action.
- `ButtonTertiary`: low-emphasis action.
- `ButtonGhost`: contextual and compact actions.
- `ButtonDestructive`: red semantic action; destructive confirm when irreversible.
- `IconButton`: icon-only with accessible name, tooltip and hit target.
All buttons support hover, focus-visible, pressed, disabled and loading states. Loading buttons prevent duplicate submission.

## Navigation
- `AppSidebar`, `SidebarGroup`, `SidebarItem`, `SidebarCollapseButton`.
- `Breadcrumbs` with direction-aware separators.
- `Tabs` and `SegmentedControl`.
- `CategoryTree` with tree semantics and drag/drop.
- `CommandPalette` with keyboard navigation.

## Content components
- `ClipboardHistoryRow`: type, preview, source, time, count, action menu.
- `LibraryItemCard` and `LibraryItemRow`.
- `CategoryCard` and `CategoryTreeRow`.
- `FavoriteItemRow`.
- `CredentialRow`: metadata only; password remains masked.
- `UploadHistoryRow`: thumbnail, date, links and delete state.
- `BackupFileCard`: version, size, date, validation and password-inclusion state.

## Form components
- `TextField`, `SearchField`, `TextArea`, `UrlField`, `CodeField`.
- `PasswordField` with reveal control only when authorized.
- `PinInput` with 4/6 digit modes and no browser autofill.
- `Select`, `Combobox`, `Switch`, `Slider`, `ColorPicker`, `DateRangePicker`.
- `HotkeyRecorder` that suspends shortcut actions during recording.

## Feedback components
- `Toast`, `ToastAction`, `InlineAlert`, `StatusBadge`, `ProgressBar`, `Skeleton`, `EmptyState`, `ErrorState`, `ConnectionState`.
- Status must pair color with icon or text.
- Progress percentage must be measured, never fabricated.

## Overlay components
- `Dialog`, `AlertDialog`, `Drawer`, `Popover`, `DropdownMenu`, `ContextMenu`, `Tooltip`.
- Dialog focus is trapped and restored. Direction and alignment follow locale.
- Destructive dialogs have safe cancel default and clear consequences.

## Screenshot editor components
- `EditorActionBar`, `EditorToolRail`, `EditorCanvas`, `EditorPropertiesPanel`, `EditorLayersPanel`, `ColorSwatch`, `StrokeWidthControl`, `OpacityControl`, `TextStylePanel`, `TextStrokeControl`, `UndoRedoGroup`.
- Tool buttons show selected state and tool-specific cursor.
- Property controls update only the selected object or selected tool default as specified.

## Window controls
- `WindowControlGroup`: minimize, maximize/restore, close.
- Buttons move to logical inline-end for RTL/LTR.
- Close and maximize icons do not mirror; group placement/order follows direction.
- Hover/pressed/destructive feedback must not obscure native window behavior.

## Empty and error states
Every list/page defines first-use empty state, filtered-empty state, loading skeleton, error state and permission/unsupported state. Each empty state must provide a relevant action, not a generic illustration alone.
