# Final performance and reliability assessment

**Requires Further Engineering.** The Windows x64 audit fixes reproducible defects and verifies core workflows. The remaining release gates include heavy live-database operations, sustained-session evidence and the supported Windows hardware and OS matrix.

## Initial condition, causes and repairs

The previous packaged build delayed main-process work during a large encrypted backup, sorted the full history for the first page, and left main or editor windows vulnerable to a blank renderer after termination. The audit also identified a clipboard capture race, redundant history refreshes, cancel and file collision gaps in restore staging, and incomplete resource cleanup during capture or upload interruption. The [deep audit](PERFORMANCE_DEEP_AUDIT.md) lists severity, root causes, fixes and subsystem coverage.

## Performance, memory and CPU

The benchmark used 100,000 clipboard history items and 10,000 library items in an isolated profile on Windows 11 build 26300. Results include cold start, tray startup, list and search percentiles, Quick Paste, settings, vault unlock, encrypted backup and main-loop delay. [Before and after numbers](PERFORMANCE_BEFORE_AFTER.md) · [Memory audit](MEMORY_LEAK_AUDIT.md) · [Stress report](STRESS_TEST_REPORT.md)

The final package twice finished 50 popup cycles, eight 4K capture/editor cycles, and two 60-second idle windows. Zero capture/editor windows survived. Visible idle averaged 0.19% and 0.21% CPU across the runs. Hidden idle was 0.01% in both. In the recorded repeat, visible private memory declined from 930.73 to 481.43 MiB after the capture workload. Cross-run CPU and memory measurements are host-specific.

## Reliability and integrity

- Type checking, lint, production build and 21 unit tests passed. Units cover history sort order, tie-breaking and integrity, portable-v1 compatibility, cancellation, wrong passphrase and archive tampering.
- The Windows Electron suite reported **54 passed, 6 conditionally skipped**. Covered the four-display capture path, native-pixel editor exports, validated upload responses and failures, backup and restore rollback, vault/PIN behavior, clipboard pressure, settings and renderer termination. The skipped fixtures require the installed or live clipboard/provider harness.
- The native listener and hook lifecycle smoke test passed on Electron 45.5.0. The final unsigned x64 NSIS installer passed clean installation and upgrade from 0.1.0 in temporary directories. Both runs passed the SQLite/native listener and real startup registration, tray, and single-instance tests. Upgrade kept the existing startup command. Uninstall removed the test executable and startup registrations. The separate renderer recovery regression passed on the unpacked release executable.
- The saved repeat of the core suite passed all seven tests, including the portable-backup workflows in development and renderer recovery plus diagnostics redaction on the actual unpacked package. Its JSON and the two-test installed upgrade report are in the evidence folder.
- Guarded Windows clipboard tests passed for consecutive capture and for typed or protected Quick Paste, including an authorized password fallback. The unpacked release uploaded a synthetic image to the real BasePic service, displayed its link in both directions, verified automatic and manual clipboard copy, and deleted the test upload. The standalone external-target Quick Paste fixture remains pending in this audit.
- The live SQLite schema and backup archive format stay compatible with the existing workspace. Backup readback authenticates encrypted content before publication. Restore validates the archive and database, verifies blobs and applies the new data in an atomic transaction. A failed transaction preserves the previous records and removes new untracked blobs when safe.
- The diagnostics regression demonstrates a bounded renderer recovery and rejection of an invalid IPC request. The export carries the correlation ID and excludes the request payload. The worker keeps credential encryption and PIN handling separate from backup key derivation. [Database audit](DATABASE_PERFORMANCE_AND_INTEGRITY_AUDIT.md) · [Recovery architecture](ERROR_HANDLING_AND_RECOVERY_ARCHITECTURE.md)

## Main files changed

- Data and backup: `src/main/records.ts`, `src/main/backup.ts`, `src/main/backup-format.ts`, `src/main/backup-worker.cjs`, `scripts/build.mjs`.
- Clipboard, screenshots and upload: `src/main/clipboard.ts`, `src/main/capture.ts`, `src/main/uploads.ts`.
- Lifecycle, IPC and localization: `src/main/index.ts`, `src/main/windows.ts`, `src/main/ipc.ts`, `src/main/lifecycle-diagnostics.ts`, `src/renderer/index.tsx`, `contracts/errors.ts` and both desktop locale dictionaries.
- Evidence and regressions: `scripts/measure-performance.cjs`, `scripts/test-installer.ps1`, `tests/e2e/recovery.spec.ts`, `tests/unit/records.test.ts`, `tests/unit/backup-format.test.ts`.

The installer is `release/performance-final/takwed-clipboard-pro-0.1.1-x64.exe`. SHA-256 is `D9FCE21537CD648AC4E4C7C8F59416A4E112DC8E86AD50DCA0E24E206A54EADD`. The first full regression and clean installer run were verified from their test summaries before the shared Playwright artifacts directory was reset by the guarded fixtures. The repeat evidence is stored outside that directory in `release/performance-final/evidence`.

## Open acceptance gates

- Live database merge/replace and retention can still hold the main thread on very large datasets. Large screenshot and clipboard writes still warrant deeper profiling. Screen capture and unsaved editor annotations are session scoped.
- Longer mixed workloads, low disk space, power interruption, sustained GPU and memory behavior, and cross-machine restore remain to be verified.
- Physical login/startup, Windows 10, further Windows 11 builds, physical keyboard and Fn behavior, RDP/elevated targets, physical monitor hot-plug, screen readers and printer output remain open.
- The NSIS package is unsigned. Provider failure paths use controlled responses. BasePic's API, terms and privacy policy were reviewed on December 3, 2026. [Provider contract](18_IMAGE_UPLOAD_BASEPIC.md) · [Risk register](28_RISKS_AND_OPEN_GATES.md)
