# 14 — Permanent Library, Categories and Search

## Category model
Categories form an unlimited-depth tree. Each category has a stable UUID, optional parent UUID, name, description, icon key, brand-safe color token, sort index, created/updated timestamps and optional soft-delete timestamp.

## Category operations
- Create root category and subcategory.
- Rename, edit description, change icon/color.
- Reorder siblings.
- Move to another parent.
- Duplicate subtree with independent IDs.
- Delete to Recycle Bin.
- Restore category subtree.

Validation rules:
- Name is required and trimmed; preserve user text after normalization.
- No category can be moved into itself or a descendant.
- Duplicate names may be allowed if they are in different parents; within one parent, show a friendly conflict and suggest a suffix.
- Deleting a parent must not silently orphan children/items.

## Item model
Supported item types: `text`, `link`, `code`, `image`, `username`, `credential`.

Common fields: UUID, category ID, title, type, optional description, sort index, favorite/pinned flags, created/updated timestamps and deletion state.

Type-specific fields:
- Text: plain text, optional rich HTML/RTF.
- Link: canonical URL for navigation plus original pasted text/title.
- Code: text body and optional language label chosen by user.
- Image: blob hash, MIME type, dimensions, thumbnail reference.
- Username: username value, optional service URL/title.
- Credential: service/title, username (ordinary text field) and encrypted password payload; password is not indexed or displayed until PIN unlock.

## Independent copies
Duplicate/copy operations create new item IDs and separate editable records. Category duplication deep-copies its subtree. Blob storage can deduplicate bytes by hash, but records must not share mutable metadata. Deleting one record decrements a blob reference count; physical blob deletion occurs only after no records or backup snapshots reference it.

## Favorites and pinning
- Favorite is a cross-category saved view.
- Pinning keeps an item near the top of its current view; it does not change category membership.
- Unfavorite/unpin never deletes.

## Search
Use SQLite FTS5 for non-secret textual fields. Search title, plain text, URL host/path, category name and user-visible description. Do not index password ciphertext or plaintext. Search should support prefix/substring-friendly behavior where feasible, tokenization for Arabic and English, and highlight matched terms safely.

Search filters:
- History vs Library.
- Item type.
- Category/subcategory.
- Date range.
- Source app for history.
- Favorites/pinned.

No OCR: screenshot images are searchable only by their user-entered title/metadata, not by text inside the image.

## Sorting and view modes
- Newest/oldest for history.
- Custom order for library categories/items.
- Alphabetical by title.
- Most used where a reliable usage count exists.
- Grid/list view preference per page, not a global forced layout.

## Bulk actions
Support select all, invert selection, delete, move, duplicate and favorite/unfavorite where relevant. Show selected count and destination summary. Bulk operations must be transactional and provide a summary of partial failures if all-or-nothing is not possible.

## Drag and drop
- Keyboard alternative for move/reorder.
- Drop target highlight and insertion line.
- Auto-scroll near list edges.
- Prevent cycles and invalid targets.
- Announce movement to assistive technology.
