# Packaged performance before and after

The comparable runs used isolated profiles on Windows 11 x64 build 26300, 100,000 history rows, 10,000 library rows, 15 IPC samples per query and 20 Quick Paste cycles. The artifacts contain a consecutive baseline/final pair recorded after the Windows verification. Values are milliseconds unless indicated. Earlier baseline onboarding launches measured 540 and 3,585 ms, so startup timing varies substantially with run conditions.

| Metric | Repeated baseline | Final |
| --- | ---: | ---: |
| Startup to onboarding | 565 | 584 |
| Hidden launch to Electron ready | 341 | 327 |
| Open application windows at hidden launch | 0 | 0 |
| History first page, median / p95 | 48.96 / 100.25 | 7.42 / 61.33 |
| Broad history search, median / p95 | 70.00 / 77.18 | 70.68 / 76.91 |
| Selective history search, median / p95 | 1.47 / 3.12 | 1.46 / 2.85 |
| Library first page, median / p95 | 8.15 / 10.08 | 8.06 / 9.84 |
| Broad library search, median / p95 | 13.39 / 13.90 | 13.15 / 13.91 |
| Navigate to history | 153.59 | 115.25 |
| Save settings | 6.43 | 4.61 |
| First Quick Paste | 312.83 | 293.59 |
| Warm Quick Paste, median / p95 | 69.28 / 75.93 | 37.51 / 44.61 |
| Vault unlock | 129.81 | 87.90 |
| Backup including disk work and readback | 3,374.32 | 3,530.51 |
| Largest observed main event-loop interval during backup | 752.90 | 89.80 |
| Visible idle CPU, average | 0.244% | 0.238% |
| Hidden idle CPU, average | 0.009% | 0.006% |
| Visible idle working set, average | 791.8 MiB | 729.1 MiB |
| Visible idle private memory, average | 595.6 MiB | 560.9 MiB |
| Hidden idle working set, average | 321.0 MiB | 321.1 MiB |
| Hidden idle private memory, average | 212.7 MiB | 211.8 MiB |

The median first history page improved 85%. The largest observed backup event-loop delay improved 88%. The end-to-end backup took 156 ms longer, and broad history search remained close to 71 ms at the median. An earlier pair reproduced the direction of these changes with a first-page median of 50.19 → 7.84 ms, a backup event-loop interval of 757.10 → 84.30 ms, and an end-to-end backup of 2,170.08 → 2,292.19 ms. Each idle row summarizes five one-second samples. Negative readings from Electron's CPU counter were treated as zero for aggregate display. Visible idle includes the warm Quick Paste renderer. Hidden idle came from a fresh launch with zero windows.

Raw files are `release/performance-final/evidence/performance-baseline.json` and `release/performance-final/evidence/performance-final.json`. [Benchmark procedure](PERFORMANCE_BASELINE.md)
