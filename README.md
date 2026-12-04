<p align="center">
  <img src="assets/brand/takwed-clipboard-pro-full-logo.png" width="250" alt="TAKWED Clipboard Pro logo">
</p>

<h1 align="center">TAKWED Clipboard Pro</h1>

<p align="center">A free, open-source clipboard manager and screenshot editor for Windows.</p>

<p align="center">
  <a href="https://github.com/fawaz404dev/TAKWED-Clipboard-Pro/releases">Releases</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="docs/screenshots/README.md">Full screenshot gallery</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="LICENSE">GPL-3.0-only</a>
</p>

![The TAKWED Clipboard Pro dashboard in dark mode, with workspace navigation and recent activity](docs/screenshots/overview.webp)

TAKWED Clipboard Pro keeps recent copies, reusable content, protected credentials, and screenshot tools in one Windows desktop workspace. Open Quick Paste while you work, find an earlier copy, or save frequently reused material in a named collection. Capture a display or a region, mark up the result, and save or share the final image. The core tools work offline and require no account.

The current source is the **0.1.1 developer preview**. The [verification report](docs/FINAL_RELIABILITY_ACCEPTANCE_REPORT.md) documents the tested Windows build and outstanding release checks.

## Features

| Area | What you can do |
| --- | --- |
| **Clipboard History** | Capture supported text, links, and images automatically. Search and filter recent copies, pause recording, exclude applications, and set retention. Consecutive identical copies are grouped. |
| **Content Library** | Save independent copies of useful content. Organize nested categories, add text and code snippets, and mark library items as favorites or pinned. Recover deleted library items through the Recycle Bin within its retention period. |
| **Quick Paste** | Open a keyboard-first popup from another app. Switch between history, library, favorites, pinned items, and protected entries. When Windows prevents direct paste, the clipboard fallback lets you paste manually. |
| **Password Vault** | Manage local credentials behind a four- or six-digit PIN. Unlock expires 30 minutes after authorization. Protected password actions require an unlocked session. |
| **Screenshot Capture** | Click a display to capture it in full, or drag to select a rectangle within or across connected displays. Annotate the result with a pen, highlighter, shapes, arrows, or text. Export, copy, or print the flattened image. |
| **Encrypted Backups** | Create a portable backup using a separate passphrase. Inspect the archive before restoring and choose Merge or Replace. Encrypted backups can include the vault. |
| **Sharing** | Enable BasePic when you want to upload a flattened screenshot. The editor shows the resulting share link and provides a copy action. Upload History keeps track of the images you shared. |
| **Windows Integration** | Keep the app available in the notification area, enable launch at Windows sign-in, and optionally replace Win+V or Print Screen in the active desktop session. |
| **Languages and Themes** | Use English or Arabic with a mirrored right-to-left layout, switch between Light, Dark, and System themes, and configure motion and density. |

## Screenshots

| Clipboard History | Content Library |
| --- | --- |
| ![Clipboard History with sample text and links](docs/screenshots/clipboard-history.webp) | ![Content Library with categories and saved snippets](docs/screenshots/library.webp) |
| **Screenshot Editor** | **Password Vault** |
| ![Screenshot Editor showing an annotation and its controls](docs/screenshots/screenshot-editor.webp) | ![Password Vault with fictional credentials and masked passwords](docs/screenshots/password-vault.webp) |
| **Arabic Light Theme** | **Encrypted Backups** |
| ![Arabic Content Library with right-to-left navigation in Light mode](docs/screenshots/arabic-light-library.webp) | ![Encrypted backup preview showing clipboard, library and credential counts](docs/screenshots/backup-restore-preview.webp) |

The [full gallery](docs/screenshots/README.md) covers all workspace routes, the nine Settings sections, all Quick Paste tabs, the capture overlay, the editor, and key dialogs. Captures use a disposable profile with synthetic clipboard, vault, and upload data.

## Getting started

1. Open [GitHub Releases](https://github.com/fawaz404dev/TAKWED-Clipboard-Pro/releases), choose the Windows x64 installer for the release you want, and review its notes and checksum. For a repository checkout or a release without an installer, use the build instructions below.
2. Run the installer and start TAKWED Clipboard Pro. The first-run screen lets you choose a language and whether to enable clipboard recording.
3. Copy something you are comfortable keeping in your local history. Open **Clipboard History** to review it or save it to the library.
4. Open **Settings → Shortcuts** to review or change the default bindings. Windows replacements are opt-in from this section.
5. Use the notification-area menu to reopen the workspace or quit background operation.

### Default shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Shift+Space` | Open Quick Paste. |
| `Ctrl+Shift+Alt+S` | Open the screenshot selection overlay. |
| `Ctrl+K` | Search the active workspace. |

Windows can restrict shortcuts and foreground activation on the secure desktop, in remote sessions, when pasting into elevated applications, or when another app owns the same chord. See the [Windows background operation guide](docs/WINDOWS_BACKGROUND_OPERATION_TROUBLESHOOTING.md) and the [compatibility matrix](docs/37_COMPATIBILITY_MATRIX.md).

### Working with screenshots

1. Start capture and click the display for a full-screen image, or drag to select a region.
2. Annotate the image in the editor. Annotations stay editable during the session.
3. Use **Save As** for a named file or choose Copy, Print, or Upload. Each output contains the rendered annotations. Quick Save can be enabled separately in Settings.

A shared image can be viewed by anyone who has its link. Review the flattened image before uploading. See [BasePic integration](docs/18_IMAGE_UPLOAD_BASEPIC.md) for current provider behavior and controls.

## Privacy and data ownership

- Clipboard history, library records, vault secrets, and preferences are kept in the local Windows profile. Clipboard capture can be paused from the workspace or tray.
- The app skips file-manager clipboard payloads such as copied folders or files. Avoid copying sensitive text while capture is active. Preview masking is a display aid.
- The vault keeps encrypted passwords and uses Windows-protected local key storage. The PIN gate protects normal app access. Software already running with the same Windows user privileges remains outside this protection model.
- Keep the portable backup passphrase in a safe place. A local PIN reset removes the vault. Restoring a previously created backup requires its separate passphrase.
- Screenshot uploads contact BasePic only on request. Update checks contact GitHub for release metadata. The app has no analytics, advertising, accounts, or cloud synchronization.
- The diagnostic export contains application and service status. The app excludes clipboard payloads, passwords, PINs, backup passphrases, and upload deletion keys. Review any export before including it in a public issue.

See the [security policy](SECURITY.md), [privacy specification](docs/30_PRIVACY_AND_TELEMETRY.md), and [backup documentation](docs/16_BACKUP_RESTORE.md).

## Build from source

Use a Windows x64 development machine with Git, Node.js **24.23.0**, pnpm **10.34.9**, Python 3, and Visual Studio Build Tools with the **Desktop development with C++** workload and a Windows SDK. [Detailed development setup](docs/48_DEV_ENVIRONMENT.md)

```powershell
git clone https://github.com/fawaz404dev/TAKWED-Clipboard-Pro.git
Set-Location TAKWED-Clipboard-Pro
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` builds and launches the desktop app. For a quick renderer or main-process rebuild, run `pnpm build`, close the running app using **Exit** in the tray, and launch again with `pnpm exec electron .`.

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm test:native
pnpm test:e2e
pnpm package:win
```

The packaging command writes the NSIS installer to `release/`. See the [maintainer release guide](docs/27_GITHUB_RELEASES.md) for signing, checksums, and artifact publication. Local build outputs, installer binaries, and signing material are excluded from Git.

## Project layout

| Path | Responsibility |
| --- | --- |
| [`src/main/`](src/main) | Electron lifecycle, SQLite storage, clipboard monitoring, secure operations, and the native bridge. |
| [`src/preload/`](src/preload) | Restricted API between the renderer and main process. |
| [`src/renderer/`](src/renderer) | React workspace, Quick Paste, selection overlay, and screenshot editor. |
| [`native/`](native) | Windows Node-API addon for notifications, shortcut overrides, and capture integration. |
| [`database/`](database) | SQLite schema and migration baseline. |
| [`locales/`](locales) | English and Arabic user-interface strings. |
| [`tests/`](tests) | Unit tests and Windows Electron regressions with isolated profiles. |
| [`docs/`](docs/README.md) | Architecture, user and maintainer guidance, and verification records. |

## Contributing and support

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Use [GitHub Issues](https://github.com/fawaz404dev/TAKWED-Clipboard-Pro/issues) for reproducible bugs and feature requests. Report vulnerabilities privately using the [security policy](SECURITY.md).

TAKWED Clipboard Pro is developed by [TAKWED](https://takwed.net/) and Fawaz Gomaa. The source code is licensed under [GPL-3.0-only](LICENSE). See the [third-party notices](THIRD_PARTY_NOTICES.md) for dependencies and fonts, and the [trademark policy](TRADEMARK_POLICY.md) for the TAKWED name, official logos, and brand assets.
