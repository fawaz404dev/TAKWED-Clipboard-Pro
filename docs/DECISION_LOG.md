# Decision Log — TAKWED Clipboard Pro

This log distinguishes direct product-owner decisions from engineering defaults chosen by the assistant after the owner delegated technical and design decisions.

## A. User-confirmed product decisions

| ID | Decision | Implementation consequence |
|---|---|---|
| U-001 | Product name is TAKWED Clipboard Pro | Use consistently in app, installer, docs and GitHub |
| U-002 | Electron is the core desktop foundation | All supporting technologies are selected around Electron |
| U-003 | Product is free and open source | No subscription, ads, paid tier or premium-only feature |
| U-004 | License is GPL-3.0-only | Include full license and SPDX metadata |
| U-005 | Separate trademark policy protects TAKWED brand | Software license does not grant official mark usage |
| U-006 | Publish on GitHub repository `fawaz404dev/TAKWED-Clipboard-Pro` | Use repository for source/releases/docs |
| U-007 | Full logo and original standalone app icon are approved | Use supplied assets; circular icon concept is rejected |
| U-008 | Rich, premium-quality, visually distinctive UI is required | No generic template or overly minimal visual approach |
| U-009 | Animations and interaction feedback should be present throughout | Define meaningful states and micro-interactions for controls |
| U-010 | Arabic/RTL and English/LTR must both be complete | Every component, titlebar control and directional animation adapts |
| U-011 | Light and Dark modes are required | Both are first-class themes |
| U-012 | Clipboard supports text, links, code/text snippets, images, usernames and password entries | Build typed content model |
| U-013 | Do not manage clipboard files, folders or ZIP files | Ignore file-manager clipboard formats |
| U-014 | Consecutive duplicates merge; non-consecutive repeats create a new record | Count only immediate repeats and preserve old records |
| U-015 | Do not display a repeat counter | Keep the consecutive count internal and omit it from history and Quick Paste responses |
| U-016 | Clipboard history retention is user-configurable | Presets 3/10/15/30/100 days plus custom |
| U-017 | User can manually clear all history | Provide clear-all action |
| U-018 | Permanent categories and subcategories are required | Unlimited nested category tree |
| U-019 | Each copied category/item is an independent copy | Deep-copy with new IDs; edits never sync between copies |
| U-020 | Recycle Bin is wanted and retention is customizable | Restore manually deleted library entities |
| U-021 | Quick Paste should target Win+V | Native hook proof-of-concept required; fallback shortcut available |
| U-022 | User may assign new hotkeys to functions and categories only | No per-item hotkeys |
| U-023 | Passwords use a 4- or 6-digit PIN | PIN-gated vault |
| U-024 | PIN access lasts 30 minutes from entry, not last use | Fixed absolute session deadline |
| U-025 | Restarting app/device locks password vault | Require PIN again after restart |
| U-026 | Forgotten PIN cannot be recovered; local reset deletes passwords | Destructive local vault reset |
| U-027 | Backups include password data | Password data must be encrypted in portable backup |
| U-028 | No cloud sync | Backups remain user-controlled files; no synchronization service |
| U-029 | Screenshot capture supports drag region and single-click full screen | One click captures the clicked display |
| U-030 | No separate window capture | Use display and region selection |
| U-031 | No OCR | Do not implement local or cloud OCR |
| U-032 | No automatic blur/redaction | User manually marks content with Pen; flatten annotation on output |
| U-033 | Screenshot editor includes Pen, Arrow, Line, Rectangle, Ellipse, Highlighter and Text | All tools independently editable during session |
| U-034 | Text supports Text Stroke | Independent outline color and width |
| U-035 | Objects can be selected, moved and modified after creation | Maintain editable object scene until export |
| U-036 | Five Arabic and five English fonts are preferred | Bundle curated local font families, not all Windows fonts |
| U-037 | New screenshot sessions use configured global defaults | Session edits do not silently alter global defaults |
| U-038 | Save As is the normal save path | Native save dialog is default |
| U-039 | Quick Save is acceptable but off by default | Optional setting, default directory under Pictures |
| U-040 | Quick Save filename includes date/time to seconds | Collision-safe unique suffix |
| U-041 | Use one free, ad-free image host | Single provider adapter in v1 |
| U-042 | Use provider's longest/default retention; do not set app expiry | Omit provider expiry parameter; no permanence guarantee |
| U-043 | The full app is free and open source | No feature gating or monetization |
| U-044 | Company and founder details belong in About/docs | Use source-backed profile values |
| U-045 | Support every connected Windows display after the owner reported the four-screen limitation | Enumerate connected displays and allow capture within and across them in physical pixels |

## B. Assistant-selected engineering defaults

These are defaults chosen to complete the design where the owner delegated decisions. Keep them configurable where indicated.

- React 19.2 + TypeScript strict + Vite.
- electron-builder/NSIS for Windows packaging and GitHub releases.
- SQLite + better-sqlite3 + Drizzle ORM; content-addressed image blob store.
- Fabric.js for annotation editing; Sharp for image processing.
- Motion for React + Lucide base icons + custom SVG motion.
- Radix primitives, Tailwind/CSS variables, Zustand, TanStack Query, Zod, React Hook Form and i18next.
- C++ Node-API addon for clipboard notifications, exact Win+V interception and selected Win32 behaviors.
- History retention default: 30 days.
- Recycle Bin default: 30 days.
- Theme default: System.
- First-run language: detect Windows; Arabic if Windows UI locale is Arabic, otherwise English.
- PIN default/recommendation: 6 digits; 4 digits remains supported.
- Backup passphrase separate from PIN, required for portable password-inclusive backups.
- Quick Save default off; directory `Pictures/TAKWED Clipboard Pro`; PNG default.
- Screenshot default hotkey `Ctrl+Shift+Alt+S`.
- Quick Paste fallback `Ctrl+Shift+Space` if Win+V hook is unavailable.
- Screenshot selection uses one overlay per Windows desktop display. The editor opens on the display where the selection started.
- Upload history stores metadata and a small thumbnail, not a duplicate full-resolution image.
- Startup with Windows is opt-in. Ordinary main-window close always hides the workspace. The tray's Exit command ends normal user sessions.
- BasePic is the initial provider adapter, subject to release-gate verification.

## C. Required evidence gates
- Verify Win+V suppression with physical keyboards before declaring compatibility across supported Windows builds.
- Custom title bar must preserve resize/maximize/Snap Layout behavior while adapting RTL/LTR.
- BasePic terms/privacy/API/quotas must be rechecked before each release.
- Font files and licenses must be downloaded from official sources and included.
- Electron line and native dependencies must be supported and secure at implementation time.
- Password vault and backup cryptography require security review.

## D. Explicitly rejected scope
Cloud sync, OCR, automatic blur/redaction, clipboard file/folder/ZIP management, window-specific capture, per-item hotkeys, all-Windows-font enumeration, telemetry, ads, subscription or paid tier, and circular app icon.

- Quick Paste defaults to Ctrl+Shift+Space. The December 3 decision adds an opt-in Win+V replacement in Settings. The hook is active only while TAKWED is running and the option is enabled. The configured Quick Paste shortcut remains available independently.
- Print Screen replacement is a separate opt-in that routes the unmodified key to TAKWED's current screenshot flow while TAKWED runs. It shares native hook infrastructure with Win+V and preserves the independent configurable screenshot shortcut.
- Credential reveal uses a short native Windows dialog after PIN authorization. Plaintext stays outside the renderer response.
- Replacing app settings from a backup requires fresh consent for startup and Windows shortcut replacements on the destination. The updater checks GitHub metadata and provides a manual link while signature and upgrade testing are open.
