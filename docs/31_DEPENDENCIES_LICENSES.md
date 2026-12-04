# 31 — Dependencies and License Governance

## License target
The application source code and project documentation use **GPL-3.0-only**. Third-party dependencies and assets must be compatible with this distribution model. Do not change to GPL-3.0-or-later without an explicit decision.

## Planned dependencies
| Package/family | Purpose | Expected license family (verify exact package version) |
|---|---|---|
| Electron | Desktop runtime | MIT |
| React / React DOM | UI | MIT |
| TypeScript | Language tooling | Apache-2.0 |
| Vite | Build | MIT |
| electron-builder | Packaging | MIT |
| electron-updater | GitHub release updates | MIT |
| Tailwind CSS | Styling | MIT |
| Radix UI | Accessible primitives | MIT |
| Motion | Animation | MIT |
| lucide-react | Icons | ISC |
| Fabric.js | Screenshot editor | MIT |
| Sharp | Image processing | Apache-2.0 |
| better-sqlite3 | SQLite binding | MIT |
| Drizzle ORM | Typed SQL | Apache-2.0 / verify package metadata |
| Zustand | State | MIT |
| TanStack Query | Async state | MIT |
| Zod | Validation | MIT |
| i18next/react-i18next | Localization | MIT |
| Pino | Logging | MIT |
| libsodium-wrappers-sumo | Backup cryptography | ISC |
| node-addon-api | Native Node-API | MIT |
| Playwright | E2E tests | Apache-2.0 |
| Vitest | Unit tests | MIT |

The table is a planning inventory, not a legal certification. Verify actual license files and transitive dependencies at implementation and release.

## Fonts
Bundle only these ten families after checking the upstream repository and including each original license/copyright notice:
Arabic: Cairo, Tajawal, IBM Plex Sans Arabic, Almarai, Noto Sans Arabic.  
English: Inter, Roboto, Poppins, Montserrat, Open Sans.

Most are distributed under SIL Open Font License 1.1 in Google Fonts, but verify each family folder and any Reserved Font Name conditions. Do not modify font files or rename reserved families. Include original license notices in `assets/fonts/licenses/`.

## Icon and illustration assets
Lucide base icons are ISC. Any Lottie/dotLottie or third-party illustration must be local, licensed for redistribution and included in the asset inventory. Do not download remote animation files at runtime.

## License scanning
- Generate dependency license report for production and development dependencies.
- Scan for GPL-incompatible packages and flag unknown/custom licenses.
- Record package version, source, license, copyright and modification status.
- Include SBOM on release where feasible.
- Keep third-party notices in `THIRD_PARTY_NOTICES.md`.

## Native dependencies
Native addons must be open source and compatible with GPL-3.0-only. Review bundled binary licensing and source availability. Do not bundle proprietary codecs or libraries without approval.

## Local dependency audit — 2026-12-02

The pinned pnpm lockfile resolves Electron 45.5.0 and React 19.2.9. The full pnpm audit reported zero known advisories at the time it ran. Build tooling was resolved with tar 8.0.5, minimatch 11.0.10 and esbuild 0.28.2 after the first scan reported known advisories in prior resolutions. The application backup parser uses tar-stream with an explicit regular-file and name allowlist.

`release/dependency-licenses.csv` and `release/takwed-sbom.cdx.json` cover 159 installed npm packages on the Windows build, including the Electron package. `release/security-audit.json` captures the advisory result separately. The SBOM records Windows-installed npm packages and does not enumerate each embedded Electron, Chromium or libvips component. The [Sharp Windows build materials](https://github.com/lovell/sharp-libvips) and the shipped Electron notices require review as part of public redistribution preparation. The bundled Sharp Windows package reports Apache-2.0 AND LGPL-3.0-or-later.

All ten bundled fonts come from the [Google Fonts upstream repository](https://github.com/google/fonts/tree/main/ofl). The original font filenames and per-family OFL notices are preserved under `assets/fonts/`.
