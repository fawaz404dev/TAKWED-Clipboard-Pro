# Performance and reliability audit

The audit compared packaged Windows builds with disposable profiles and reviewed the main process, preload, renderers, native bridge and storage services. The [baseline](PERFORMANCE_BASELINE.md) records the workload. The [acceptance report](FINAL_RELIABILITY_ACCEPTANCE_REPORT.md) records execution results and open gates.

| Severity | Finding and cause | Change |
| --- | --- | --- |
| High | Backup key derivation and SQLite `VACUUM` ran synchronously on the main thread, delaying shortcuts, IPC, tray events and cancellation while backing up a large workspace. | Run the existing Argon2id and compaction of the isolated snapshot in short-lived workers. Archive the compacted snapshot only after the worker finishes. |
| High | The main and editor windows could survive renderer termination as blank windows. | Destroy failed windows, release editor state, and reopen a visible workspace at most once every 30 seconds. Keep a hidden workspace resident in the tray. |
| Medium | History's constant pin column forced a full ordering pass even for the first page. | Preserve the timestamp and rowid order while allowing SQLite to use the existing history timestamp index. |
| Medium | The clipboard could change after async normalization and before committing the result. | Recheck the notification, Windows sequence, pause flag and write guard immediately before committing the record or blob. |
| Medium | A burst of clipboard changes each invalidated the same active renderer queries. | Batch the invalidation of history-dependent queries in a fixed 60 ms window. Recording continues in the main process. |
| Medium | Restore staging could keep copying after cancellation and could fail if another operation published the same verified image first. | Use the owner-window cancellation signal before the transactional commit. Accept an existing content-addressed file only after validating its checksum. |
| Medium | An interrupted selection could keep cropping remaining display tiles, and editor export could write an old screenshot to the clipboard after the editor closed. | Stop starting more crop work after the selection changes. Verify editor ownership immediately before the clipboard write. |
| Medium | HTTP error bodies could remain unread, and an upload cancelled after the server response could still be saved to local upload history. | Release response bodies and recheck cancellation before the local commit. If the provider already returned a valid deletion key, attempt remote cleanup with the existing bounded delete call. |
| Medium | Retention failure during initial startup could prevent the workspace opening. | Contain scheduled maintenance failures, including the initial pass, and record a redacted incident. The manual cleanup continues to report errors to its caller. |
| Medium | IPC and renderer failures lacked correlation between a returned error and exported diagnostics. | Record a fixed route name, typed error code or Electron reason, severity and retry flag in a bounded local buffer. Include the existing IPC correlation ID. |

## Subsystem coverage

- [Electron architecture](11_ARCHITECTURE.md), [Windows lifecycle](APPLICATION_LIFECYCLE_ARCHITECTURE.md) and [recovery](ERROR_HANDLING_AND_RECOVERY_ARCHITECTURE.md) cover process boundaries, tray ownership, resources and faults.
- [IPC contracts](20_IPC_CONTRACTS.md), [clipboard engine](13_CLIPBOARD_ENGINE.md) and [Quick Paste](43_WINDOW_TRAY_POPUP_SPEC.md) cover sender and input validation, async ordering, focus and fallback.
- [Screenshot capture and editor](17_SCREEN_CAPTURE_EDITOR.md), [BasePic](18_IMAGE_UPLOAD_BASEPIC.md) and [Vault security](15_PASSWORD_VAULT_SECURITY.md) cover session cleanup, deliberate uploads and protected values.
- [Database](DATABASE_PERFORMANCE_AND_INTEGRITY_AUDIT.md), [encrypted backup](16_BACKUP_RESTORE.md), [memory](MEMORY_LEAK_AUDIT.md) and [stress testing](STRESS_TEST_REPORT.md) cover local data, resource lifetimes and reproducible evidence.

The larger remaining synchronous paths are retention and bulk imports against the live database, integrity and category validation during restore, writes for large clipboard images, and secure stream processing in bounded frames. A library-wide sort and all-match FTS searches remain workload-dependent. Moving live transactions requires an ownership design that preserves transaction boundaries, cancellation behavior, backup compatibility and predictable interaction with the clipboard and vault.
