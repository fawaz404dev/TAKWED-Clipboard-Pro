# Development environment and build instructions

Use a Windows x64 host for the native clipboard listener, shortcut integration, Electron end-to-end tests, and NSIS packaging. Review the [compatibility matrix](37_COMPATIBILITY_MATRIX.md) for the difference between supported targets and verified hardware. The development commands below use PowerShell.

## Toolchain

| Tool | Requirement |
| --- | --- |
| Git | Clone the repository and review changes. |
| Node.js | The project pins `24.23.0` in [`.node-version`](../.node-version). |
| pnpm | Install `10.34.9`, the version pinned in [`package.json`](../package.json). |
| Visual Studio Build Tools | Install the **Desktop development with C++** workload and a Windows SDK. |
| Python | Install a Python 3 version supported by the bundled `node-gyp`. Make it discoverable on `PATH`. |

```powershell
git clone https://github.com/fawaz404dev/TAKWED-Clipboard-Pro.git
Set-Location TAKWED-Clipboard-Pro
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` prepares native dependencies for Electron, builds the application, and launches the local desktop executable. It runs from the generated `dist/` output. Source changes require a rebuild and a full application restart. Clicking the window close button normally hides the app in the tray and leaves the old process running.

```powershell
# After changing TypeScript, CSS, or locale files
pnpm build
# Use Exit from the existing app's tray menu before starting it again.
pnpm exec electron .
```

After editing C++ code, run `pnpm native:build` before restarting. If Electron reports a native module version mismatch or the SQLite binary cannot load, run `pnpm prepare:desktop`, then rebuild and restart.

## Test commands

| Command | What it checks |
| --- | --- |
| `pnpm lint` | JavaScript and TypeScript rules. |
| `pnpm typecheck` | Strict TypeScript compilation. |
| `pnpm test` | Unit and database tests using Electron's Node runtime. |
| `pnpm test:native` | Windows native listener and hook lifecycle. |
| `pnpm test:e2e` | Electron integration and workspace behaviors using temporary profiles. |
| `pnpm package:win` | Build a Windows x64 NSIS installer with the current release configuration. |

Run `pnpm prepare:desktop` and `pnpm build` before running tests on a fresh checkout. Some native integration checks need a real Windows session and are conditional in automated runs. Follow the [test strategy](24_TEST_STRATEGY.md) and use the dedicated [gallery test](screenshots/README.md) to reproduce public images.

## Fonts, profiles, and release artifacts

The editor includes open-licensed font families with per-family notices. Public clones use the available interface fallback fonts if the optional licensed Thmanyah Sans faces are absent. Developers with rights to those files can supply their original `light`, `regular`, `medium`, `bold`, and `black` OTF files in `assets/fonts/thmanyah-sans/`. A packaged build uses the local profile's `fonts/thmanyah-sans/` directory or an installed Windows face when available. [Font manifest and provider terms](../assets/fonts/FONT_MANIFEST.md)

Use dedicated profiles and synthetic test inputs. Keep local databases, screenshots made with private data, backups, certificates, package output, and environment files outside Git. The desktop application does not need a BasePic key for the current integration. Use the [release guide](27_GITHUB_RELEASES.md) for signing and publishing, and the [background operations guide](WINDOWS_BACKGROUND_OPERATION_TROUBLESHOOTING.md) for startup and shortcut troubleshooting.
