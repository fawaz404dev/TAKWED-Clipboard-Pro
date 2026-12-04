# Stress test report

## Workload

The packaged benchmark uses temporary local profiles on Windows 11 x64 build 26300. The 100,000 history and 10,000 library fixtures cover first-page and prefix-search costs through the real sandboxed IPC bridge. Paging and same-timestamp order are also verified independently. Encrypted backup measures both elapsed time and main event-loop latency through snapshot, compression, encryption, readback and publication. The vault fixture uses a synthetic PIN and locks after measuring unlock.

The extended profile sets `TAKWED_SOAK_CYCLES=50`, `TAKWED_CAPTURE_CYCLES=8`, and `TAKWED_IDLE_SAMPLES=60`. It opens and dismisses Quick Paste, opens the overlay and editor with controlled 3840×2160 pixels, and checks that no capture window remains. It samples visible then hidden process metrics once per second. The connected-screen test exercises real display capture separately, including the four displays connected on this host.

The Windows suite covers list updates, failures during restore, cancellation, repeated input routing, abrupt renderer termination, multi-display native pixels, 4K editor exports and controlled BasePic responses. Network failures are exercised with controlled responses. The tests use temporary profiles and synthetic data. [Performance measurements](PERFORMANCE_BEFORE_AFTER.md)

## Extended run results

| Measurement | Result |
| --- | ---: |
| Popup cycles | 50 |
| Warm popup opening, median / p95 | 39.48 / 48.89 ms |
| 4K capture and editor cycles | 8 |
| Load a 4K fixture into the overlay, median / p95 | 325.14 / 444.53 ms |
| Select the display to opening its editor, median / p95 | 649.67 / 1,045.74 ms |
| Capture and editor windows left after closing | 0 |
| Largest main event-loop interval during backup | 82.20 ms |
| Average CPU across 60 seconds of visible idle | 0.21% |
| Average CPU across 60 seconds of hidden idle | 0.01% |

The capture cycles use one controlled display and a flat-color 4K PNG. Images with higher detail and several concurrent display tiles can cost more. The 4K editor took about one second on the slower cycles and had a median of 1.00 seconds in the earlier run, which averaged 0.19% visible idle CPU. Raw timings and process samples for the repeat are in `release/performance-final/evidence/performance-stress.json`. [Memory audit](MEMORY_LEAK_AUDIT.md)

## Longer-running gates

The measured session provides bounded stress evidence. An hours-long or overnight mixed workload, repeated high-entropy multi-display capture while importing a large backup, system disk exhaustion, physical suspend and resume, and prolonged Windows 10 or restricted-user testing remain open. [Open gates](28_RISKS_AND_OPEN_GATES.md)
