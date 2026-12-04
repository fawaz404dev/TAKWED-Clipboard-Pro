# 36 — Data Retention and Deletion Matrix

| Data class | Storage | Default retention | Delete behavior | Backup |
|---|---|---|---|---|
| Clipboard History | SQLite + optional blob | 30 days | Auto-purge after configured 3/10/15/30/100/custom days; manual delete | Included |
| Permanent Library Items | SQLite + blob | Until user deletes | Manual delete → Recycle Bin | Included |
| Categories | SQLite | Until user deletes | Manual delete → Recycle Bin | Included |
| Recycle Bin | SQLite snapshots/references | 30 days | Auto-purge after configurable retention | Included only while present at backup time |
| Password Vault | Encrypted SQLite fields + local key wrapper | Until user deletes/reset | PIN reset destroys local vault and key | Included encrypted in backup |
| Upload History | SQLite + small thumbnail | Until user deletes | Local delete removes local record; separate remote delete if supported | Included |
| Remote BasePic Image | BasePic servers | Provider default until deleted/removed | User-initiated remote delete where key available | Not stored as a cloud copy by app |
| App Settings | SQLite/config | Until changed/reset | Reset per section or all | Included |
| Diagnostic Logs | Local rotating files | 7 days default | Auto-rotate; user can clear | Excluded |
| Cache/temporary files | Local cache | Short-lived | Cleanup on shutdown/maintenance | Excluded |
| Backup Files | User-selected local path | Until user deletes | Manual deletion; scheduled retention only if enabled | Backups are the archive |

## Deletion semantics
- Deleting a history item is permanent from History; it does not delete a separately saved library copy.
- Deleting a library item/category is recoverable through Recycle Bin until expiry or permanent deletion.
- Expired history is purged and not sent to Recycle Bin.
- PIN reset destroys local password vault data and does not place it in Recycle Bin.
- Deleting local upload history does not delete the remote image. The UI must distinguish local record deletion from remote deletion.
- Deleting a remote upload does not automatically delete the local screenshot saved by the user.
