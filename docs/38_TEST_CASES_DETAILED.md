# 38 — Detailed Test Cases

## Clipboard/history
- TC-CLIP-001: Copy plain text from Notepad; item appears at top.
- TC-CLIP-002: Copy same text three consecutive times; one row with count 3.
- TC-CLIP-003: Copy A, then B, then A; two A records remain.
- TC-CLIP-004: Copy URL bookmark; URL and title are preserved.
- TC-CLIP-005: Copy image; thumbnail and full blob reference persist.
- TC-CLIP-006: Copy file/folder from Explorer; no history item is created.
- TC-CLIP-007: Rapid clipboard writes; app remains responsive and does not miss the final value.
- TC-CLIP-008: Clipboard locked by another app; retry is bounded and future events still work.
- TC-CLIP-009: App writes clipboard for paste; it is not re-captured as a new history item.
- TC-CLIP-010: Pause capture; no new records until resume.

## Library
- TC-LIB-001: Create root and nested categories to multiple levels.
- TC-LIB-002: Attempt move category into descendant; rejected.
- TC-LIB-003: Duplicate category tree; all IDs are new and original remains unchanged.
- TC-LIB-004: Duplicate item; edit copy; original unchanged.
- TC-LIB-005: Move item between categories; category and sort order update.
- TC-LIB-006: Delete category with contents; user must choose safe behavior.
- TC-LIB-007: Restore deleted category with subtree.
- TC-LIB-008: Bulk delete/move and partial failure report.

## Quick Paste and shortcuts
- TC-POP-001: Win+V opens app popup when native hook enabled and verified.
- TC-POP-002: Win+V hook disabled; Windows behavior remains untouched and fallback works.
- TC-POP-003: Popup keyboard navigation and Escape close.
- TC-POP-004: Paste text into Notepad.
- TC-POP-005: Paste rich HTML into compatible editor.
- TC-POP-006: Paste image into compatible editor.
- TC-POP-007: Foreground restore denied; clipboard retains payload and fallback message appears.
- TC-HOT-001: Register conflicting shortcut; show conflict and keep previous binding.
- TC-HOT-002: Recorder does not trigger existing shortcut actions.

## Password vault and backup
- TC-VAULT-001: Set 4-digit PIN and unlock.
- TC-VAULT-002: Set 6-digit PIN and unlock.
- TC-VAULT-003: Wrong PIN; no reveal/copy and delay applied.
- TC-VAULT-004: Use password at minute 29; session still expires at minute 30 from entry.
- TC-VAULT-005: Restart app before minute 30; vault locked.
- TC-VAULT-006: Reset PIN; local passwords and key destroyed, non-password data remains.
- TC-BACKUP-001: Create full backup including password data with separate passphrase.
- TC-BACKUP-002: Wrong passphrase; no restore writes.
- TC-BACKUP-003: Corrupt encrypted chunk; validation fails.
- TC-BACKUP-004: Restore on fresh Windows user; passwords available after new PIN setup.
- TC-BACKUP-005: Simulate disk full during restore; original profile preserved.
- TC-BACKUP-006: Merge conflicting IDs; no silent overwrite.

## Screenshot/editor
- TC-CAP-001: Drag region; output dimensions match selected pixels.
- TC-CAP-002: Single click on each connected display and check native pixel dimensions.
- TC-CAP-005: Drag across differently scaled, offset displays and check pixel alignment and transparent gaps.
- TC-CAP-006: Change the display topology while overlays are open and verify cleanup and retry.
- TC-CAP-003: Escape cancels overlay.
- TC-CAP-004: 150% DPI selection maps correctly to physical pixels.
- TC-EDIT-001: Add Pen path, select, move and change width.
- TC-EDIT-002: Add arrow and adjust head size/color.
- TC-EDIT-003: Add rectangle/ellipse with transparent fill.
- TC-EDIT-004: Add highlighter and verify opacity.
- TC-EDIT-005: Add Arabic text with Text Stroke.
- TC-EDIT-006: Mixed Arabic/English and punctuation render correctly.
- TC-EDIT-007: Undo/Redo sequence across object/property changes.
- TC-EDIT-008: Change z-order; visual stacking matches controls.
- TC-EDIT-009: Draw opaque pen over password; export contains flattened pixels with no removable object.
- TC-EDIT-010: New screenshot session uses global defaults, not prior session edits.

## Export/upload
- TC-EXP-001: Save As opens dialog and writes PNG.
- TC-EXP-002: Quick Save is disabled initially.
- TC-EXP-003: Enable Quick Save; directory is created and filename timestamped.
- TC-EXP-004: Two saves in same second; no overwrite.
- TC-EXP-005: Print opens OS dialog.
- TC-UP-001: Upload only after click; no automatic upload.
- TC-UP-002: Upload valid PNG; page and direct URLs displayed.
- TC-UP-003: Upload >50 MB; clear size error and local image preserved.
- TC-UP-004: Provider timeout/quota; retry available, no duplicate automatic re-upload without confirmation.
- TC-UP-005: Delete remote image using encrypted delete key.

## Localization/accessibility
- TC-I18N-001: Switch to Arabic; sidebar and titlebar controls move.
- TC-I18N-002: Switch back to English; layout reverses and state remains.
- TC-I18N-003: URL/email/path remains LTR inside RTL UI.
- TC-I18N-004: Dialog focus trap and restoration.
- TC-A11Y-001: Keyboard-only navigate dashboard/history/library/settings.
- TC-A11Y-002: Reduced motion removes spatial transitions but preserves feedback.
