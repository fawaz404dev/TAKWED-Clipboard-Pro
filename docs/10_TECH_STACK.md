# 10 — Technology Stack Decisions

## Baseline as of 2026-12-02
Electron 45 is the latest stable release surfaced by the official Electron release page at the time this handoff was prepared. It bundles Chromium 156 and Node.js 24.22.0. Electron supports only the latest three stable major lines; before implementation, Codex must verify the latest stable security-supported line and pin the newest supported patch. Do not stay on an unsupported line merely because it appears in this document.

## Selected stack
| Layer | Choice | Reason |
|---|---|---|
| Desktop runtime | Electron 45.x baseline | User explicitly selected Electron; native Windows integration plus rich UI |
| UI framework | React 19.2 | Mature component model for a large multi-screen app |
| Language | TypeScript strict | Safer contracts across renderer, preload and main |
| Build | Vite + dedicated main/preload builds | Fast development and separated bundles |
| Packaging | electron-builder 26.x, NSIS | Windows installer and GitHub publishing |
| Auto-update | electron-updater | GitHub Releases update checks, download and verification |
| UI styling | Tailwind CSS + CSS variables + custom components | Consistent token-driven styling without generic component-kit appearance |
| Accessible primitives | Radix UI | Focus, dialogs, menus, popovers and keyboard behavior |
| Animation | Motion for React (`motion`) + CSS/SVG | Layout, presence, gestures and micro-interactions |
| Base icons | lucide-react | Consistent outline icon language; animate via Motion/SVG |
| Optional vector animation | dotLottie only for local, licensed onboarding/empty-state assets | Avoid external runtime downloads and unnecessary weight |
| Screenshot editor | Fabric.js | Object selection, transform, z-order, freehand paths, text and export |
| Image processing | Sharp | Format conversion, metadata stripping, thumbnails and export validation |
| Database | SQLite via better-sqlite3 | Embedded, transactional, reliable local persistence |
| Typed SQL | Drizzle ORM + migrations | Typed schema and maintainable migrations |
| UI state | Zustand | Lightweight UI/session state |
| Async cache | TanStack Query | Async IPC-backed queries and invalidation |
| Validation | Zod | Runtime validation for IPC, forms and imported backup manifests |
| Forms | React Hook Form | Complex settings and wizard forms |
| Localization | i18next + react-i18next | Namespaced en-US/ar-EG dictionaries and live locale change |
| Logging | Pino | Structured, redacted local logs |
| Local secrets | Electron asynchronous safeStorage (Windows DPAPI) | OS-protected local key wrapping; never overstate same-user malware protection |
| Backup crypto | libsodium Argon2id + XChaCha20-Poly1305 secretstream | Authenticated streaming encryption for large portable backups |
| Native Windows | C++ Node-API addon (`node-addon-api`) | Clipboard listener, low-level keyboard hook and selected Win32 helpers |
| Testing | Vitest + Playwright Electron E2E | Unit, integration and real Electron flows |
| CI | GitHub Actions Windows runners | Native build/test/package on target OS |

## Build tooling rules
- Use pnpm with a committed lockfile and exact dependency versions.
- Keep Electron main, preload and renderer bundles separate.
- Native modules must be externalized correctly from Vite and rebuilt/validated for the pinned Electron ABI/API.
- Do not use a web-only build pipeline that silently bundles native dependencies into the renderer.
- Use electron-builder directly as the primary packaging tool because GitHub publishing, code signing and auto-update are needed. Do not combine Forge and electron-builder pipelines without a specific tested reason.

## Why not a generic UI kit
A prebuilt dashboard kit would limit the visual identity and produce generic screens. Use Radix behavior primitives and build TAKWED-specific visual components, states and animations.

## Dependency governance
Before adding a package, check maintenance, security advisories, license compatibility with GPL-3.0-only, native build support and bundle-size impact. Record it in `docs/31_DEPENDENCIES_LICENSES.md`. Pin versions and review transitive dependencies on each release.
