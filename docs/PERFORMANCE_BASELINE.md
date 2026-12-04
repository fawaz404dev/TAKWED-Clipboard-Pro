# Performance baseline

Measured on December 3, 2026 with the previous packaged x64 executable from `release/windows-background/win-unpacked`. The host ran Windows 11 build 26300 with 16 logical processors. The harness created a temporary profile, disabled clipboard recording before onboarding, and seeded 100,000 history rows and 10,000 library rows. The backup test wrote and authenticated a local fixture inside the temporary profile.

| Operation | Baseline |
| --- | ---: |
| New profile to onboarding | 540 ms |
| Hidden startup to Electron ready | 415 ms |
| Main application windows at hidden startup | 0 |
| History first page, median / p95 | 56.92 / 71.71 ms |
| Broad history search, median / p95 | 71.02 / 81.66 ms |
| Selective history search, median / p95 | 1.92 / 3.34 ms |
| Library first page, median / p95 | 9.46 / 11.23 ms |
| Broad library search, median / p95 | 14.41 / 16.71 ms |
| First Quick Paste open | 359.92 ms |
| Warm Quick Paste, median / p95 | 77.38 / 100.00 ms |
| Backup create and authenticated readback | 3,390.80 ms |
| Largest observed main event-loop interval during backup | 758.60 ms |
| Vault unlock | 132.24 ms |

Each query used 15 IPC round trips. Quick Paste used 20 open/dismiss cycles. The harness also obtained five one-second visible and hidden process samples from `app.getAppMetrics()` and recorded main heap and external memory. The event-loop histogram used 10 ms resolution and observed the whole backup operation, including SQLite and file I/O. Startup figures represent one launch per mode and are sensitive to filesystem caching.

This initial run established the pre-change workload. The repeat baseline is preserved in `release/performance-final/evidence/performance-baseline.json`. Run `node scripts/measure-performance.cjs <packaged-exe> <output.json>` against an extracted build. Each run uses a fresh temporary profile. Use an evidence path outside the default Playwright output directory.
