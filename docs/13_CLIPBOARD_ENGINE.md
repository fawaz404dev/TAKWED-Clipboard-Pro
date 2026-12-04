# 13 — Clipboard Engine

## Responsibilities
The Clipboard Engine is the trusted main-process service that receives native change notifications, reads supported formats, normalizes payloads, applies privacy/capture policy, fingerprints content and writes history records.

## Event lifecycle
1. Native addon emits `clipboardChanged(sequenceNumber)` after `WM_CLIPBOARDUPDATE`.
2. Main process checks app state: monitoring enabled, not paused, not in a sensitive pause window and not an app-originated write.
3. Read available formats using Electron's main-process clipboard API.
4. Apply an allowlist of supported formats and reject file/folder formats.
5. Resolve delayed rendering/contention with bounded retries (for example 3 attempts with short backoff); do not spin.
6. Convert supported payloads into an internal `ClipboardPayload`.
7. Enforce size caps before loading large payloads into memory.
8. Compute a stable fingerprint over type + normalized payload bytes + relevant rich-format data.
9. Apply consecutive-only duplicate logic.
10. Persist metadata and payload/blob transactionally.
11. Notify renderer queries through an event/invalidation channel that carries IDs and metadata, never sensitive payloads unnecessarily.

## Format allowlist
- `text/plain`: plain text.
- `text/html`: sanitized/stored rich text representation; do not render arbitrary HTML unsafely.
- `text/rtf`: optional rich text preservation.
- `image/png`, `image/jpeg`, other image MIME types supported by the OS: normalize to a supported image blob.
- Electron bookmark format: title + URL.
- URL-looking plain text: classify as link when the entire trimmed text is a valid URL; retain original text.

## Format denylist
- `text/uri-list` entries representing `file://` paths.
- Windows `CF_HDROP` file/folder copy payloads.
- Shell file descriptors and other file-manager clipboard formats.
- Unknown binary formats that cannot be safely represented.

Do not add file/folder/ZIP clipboard support in a later “convenience” patch without an explicit product-owner decision.

## Content size policy
- Text: configurable safe maximum (initial default 5 MiB UTF-8); if exceeded, skip capture and show a non-blocking notice with an option to copy manually without storing.
- Images: configurable maximum (initial default 50 MiB); if exceeded, skip history capture and explain why.
- Rich HTML: cap independently and sanitize on preview.
- Keep large processing off the UI thread. Avoid duplicating huge buffers.

## Fingerprinting and duplicate rules
Use SHA-256 for content fingerprinting. For text, preserve meaningful whitespace and line breaks; do not trim internal text. A separate normalized URL field may be used for search but not for destructive deduplication. The current top record is the only candidate for consecutive merge. Any different clipboard event breaks the consecutive sequence, even if that event is not stored (for example, an unsupported file copy) unless the product explicitly defines unsupported events as ignored; define and test this consistently. Recommended rule: any OS clipboard sequence change breaks the previous consecutive group, but unsupported payloads are not inserted.

## Self-write suppression
All writes initiated by the app must carry an in-memory operation marker and record the resulting sequence number. Do not capture app-originated writes as new history entries unless the user explicitly re-copies the content after the write. Ensure marker expiry and failure cleanup.

## Privacy controls
- Pause capture now / resume capture.
- Optional auto-pause while a user-defined excluded app is foregrounded.
- Excluded application list by executable identity/path, with clear explanation that app identity can change after updates.
- Optional preview masking heuristic for high-entropy or password-like strings; it is a visual precaution only and must never be described as reliable password detection.
- Never log content, even on parser errors.

## Failure behavior
- Clipboard temporarily unavailable: bounded retry, skip current event if still unavailable, keep listener active.
- Unsupported type: ignore and record only a non-sensitive reason code.
- Storage full: stop persistence gracefully, keep app responsive, show recovery notice; do not silently delete saved library items.
- Database locked: retry briefly, then queue only a bounded number of lightweight event references; never keep unbounded payloads in memory.
- Native listener lost: attempt re-registration; expose degraded state and fallback polling only as a low-frequency emergency fallback using sequence checks, not as the primary mechanism.

## Tests
Cover rapid repeated copy, alternating A/B/A, large images, rich text, URL bookmarks, file-manager copy exclusion, clipboard contention, app-originated paste suppression, capture pause/resume, excluded app, process restart and database full.

## Performance and interruption follow-up

After asynchronous clipboard decoding, the capture loop compares the current Windows sequence and latest observed notification and checks pause and own-write state immediately before image persistence and record insertion. A skipped input interrupts duplicate grouping. Renderer invalidation is batched separately and leaves capture order in the main process. [Performance audit](PERFORMANCE_DEEP_AUDIT.md)
