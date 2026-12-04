# 23 — Performance and Reliability Budgets

These are initial engineering targets to validate on a documented reference Windows machine. If measurement shows a target is unrealistic, document the evidence and revise the target before release; do not fake results.

## Responsiveness targets
- Cold start to usable main window: target ≤ 3.0 s on reference hardware.
- Quick Paste popup visible after hotkey: target p95 ≤ 250 ms after native event.
- Clipboard event handling for ordinary text: target p95 ≤ 150 ms excluding disk contention.
- Small image capture to editor: target p95 ≤ 600 ms on reference hardware.
- Common history/library search: target p95 ≤ 300 ms for 100k metadata records with FTS5 and virtualization.
- Button feedback: visual pressed state within one frame; action completion is reported only when complete.

## Resource targets
- Idle CPU: target < 1% average over a 5-minute idle sample on reference hardware.
- No periodic full clipboard reads; use native events.
- Idle memory target is measured and tracked; avoid hard-coded promises until real Electron build profiling. Keep large images out of React state and avoid base64 copies.
- Virtualize long history/library lists.
- Limit thumbnails and use bounded caches.
- Use worker/utility process for CPU-heavy image processing when profiling shows UI stalls.

## Reliability
- App remains running in tray without main window.
- Clipboard listener can recover from transient clipboard contention.
- Database writes are transactional and WAL checkpointing is controlled.
- Backup/restore are crash-safe and rollback-capable.
- Upload failure never deletes local screenshot.
- Hotkey registration failures are visible and recoverable.
- App shutdown unregisters native hooks and flushes database state.

## Stress tests
- 100k history items.
- 10k library items and deep category tree.
- Rapid clipboard changes (10+ per second).
- Large text and images near configured limits.
- Repeated open/close Quick Paste.
- Repeated screenshot capture/edit/export.
- Database file near available disk limit.
- Restore while storage is nearly full.
- Long idle session across a workday.

## Memory and object lifecycle
- Release Blob URLs and canvas resources when windows close.
- Dispose Fabric objects/canvas and image buffers.
- Do not retain old screenshot sessions indefinitely.
- Bound event queues and retries.
- Use `AbortController` for cancellable uploads and background operations where supported.
