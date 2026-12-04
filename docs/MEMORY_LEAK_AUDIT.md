# Memory and resource audit

The harness sums Electron process working sets and private memory on Windows. Summing working sets can count shared pages more than once. It also records the main process V8 heap, external memory and the runtime's ArrayBuffer counter. One-second samples describe this host and workload. Startup, filesystem caches and Chromium process reuse can change readings between runs.

The resource review traced Electron windows, renderer subscriptions, IPC query caches, native hook shutdown, screen PNGs, original editor buffers, request streams, worker exits, native dialogs, backup staging and SQLite connections. Quick Paste retains a warm window intentionally and unmounts its active session on dismissal. The capture service removes transient PNGs when it cancels selection or closes an editor. Backup jobs terminate each worker before removing staging. The provider closes rejected HTTP response bodies, and cancelled late uploads attempt bounded cleanup using the validated response key.

A visible-window placement timer is cleared when its window is destroyed. History broadcasts use a single renderer timer with explicit disposal. Windows release failed renderer windows and keep recovery bounded. Current profiling does not establish long-duration GPU or driver memory behavior. [Measured results](PERFORMANCE_BEFORE_AFTER.md)

| Extended idle sample after 50 popup and 8 capture cycles | First visible | Last visible | First hidden | Last hidden |
| --- | ---: | ---: | ---: | ---: |
| Aggregate working set | 942.54 MiB | 627.06 MiB | 326.41 MiB | 312.61 MiB |
| Aggregate private memory | 930.73 MiB | 481.43 MiB | 219.25 MiB | 202.89 MiB |
| Main V8 heap | 15.21 MiB | 14.82 MiB | 18.30 MiB | 11.72 MiB |
| Main external memory | 20.63 MiB | 5.60 MiB | 4.29 MiB | 4.06 MiB |
| Electron process count | 5 | 5 | 4 | 4 |

All 60 visible idle samples recorded five processes. In the first run the immediate post-editor count briefly reached six and settled to five by the first idle sample. Hidden startup used four and opened zero application windows. Electron reported zero for its main ArrayBuffer counter throughout the run. The bounded runs showed reclamation of working and private memory after capture. Hours-long mixed use, GPU memory and higher-entropy image capture remain open. [Stress report](STRESS_TEST_REPORT.md)
