# Third-party notices

TAKWED Clipboard Pro source is licensed under GPL-3.0-only. Each third-party component retains its own license and copyright notices. The release directory contains the version-specific npm inventory (`dependency-licenses.csv`) and CycloneDX SBOM (`takwed-sbom.cdx.json`).

| Component | Version | License |
|---|---|---|
| Electron | 45.5.0 | MIT. The distribution also ships Chromium and other notices. |
| React and React DOM | 19.2.9 | MIT |
| Radix Dialog | 1.3.1 | MIT |
| TanStack React Query | 5.108.4 | MIT |
| Lucide React | 1.85.0 | ISC |
| Motion | 14.14.0 | MIT |
| Fabric | 7.4.0 | MIT |
| i18next / react-i18next | 27.2.10 / 18.0.3 | MIT |
| Zod | 4.6.7 | MIT |
| better-sqlite3 | 13.2.0 | MIT. The bundled SQLite sources are public domain. |
| Drizzle ORM | 0.45.4 | Apache-2.0 |
| Sharp | 0.35.6 | Apache-2.0. The Windows binary package also includes LGPL-3.0-or-later code. |
| libsodium-wrappers-sumo | 0.8.4 | ISC |
| tar-stream | 3.3.0 | MIT |
| Node-API C++ wrapper | 8.9.2 | MIT |

Upstream sources and licensing for the native image libraries are documented in [sharp-libvips](https://github.com/lovell/sharp-libvips). Electron source and binary distributions are maintained in the [Electron repository](https://github.com/electron/electron). The ten screenshot editor font families use the original upstream [Google Fonts sources](https://github.com/google/fonts/tree/main/ofl) and [per-family OFL notices](assets/fonts/licenses).

The release SBOM describes installed npm packages. It does not enumerate every component embedded inside Chromium or the libvips binaries. See the [dependency audit](docs/31_DEPENDENCIES_LICENSES.md) for the distribution review gate.
