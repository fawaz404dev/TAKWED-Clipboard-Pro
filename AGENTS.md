# AGENTS.md — TAKWED Clipboard Pro

## Mission
Build **TAKWED Clipboard Pro**, a production-quality Windows desktop clipboard manager and screenshot capture/editor. The repository is `https://github.com/fawaz404dev/TAKWED-Clipboard-Pro`. The product is free and open source under **GPL-3.0-only**. TAKWED names and visual marks are separately protected by the trademark policy.

## Mandatory reading order
Before editing or generating application code, read:
1. `MASTER_PROMPT.md`
2. `docs/DECISION_LOG.md`
3. `docs/00_EXECUTIVE_BRIEF.md`
4. `docs/01_PRODUCT_REQUIREMENTS.md`
5. `docs/02_FEATURE_SPECIFICATION.md`
6. `docs/03_SCREEN_INVENTORY.md`
7. `docs/04_SCREEN_AND_DIALOG_SPECS.md`
8. `docs/07_DESIGN_SYSTEM.md`
9. `docs/09_LOCALIZATION_RTL_LTR.md`
10. `docs/10_TECH_STACK.md` and `docs/11_ARCHITECTURE.md`
11. The relevant feature, security, database, IPC, testing and acceptance documents before implementing each module.

Do not treat a document title as a substitute for reading its content. Follow cross-references.

## Non-negotiable product rules
- Electron.js is the desktop foundation. The app is Windows-first and the first release target is 64-bit Windows.
- Build a real application, not a static mockup. Every visible action must work or be clearly disabled with an explanation.
- The UI must be premium, visually rich, distinctive, interactive and carefully animated. Do not replace it with a generic admin template or an overly minimal UI.
- Every screen and component must support both English/LTR and Arabic/RTL. This includes custom title-bar controls, sidebars, menus, dialogs, tables, toolbars, editor panels, tooltips, transitions and directional gestures. Use logical CSS properties and direction-aware motion.
- Light and Dark themes are both first-class. System theme is supported.
- The approved full logo and original app icon in `assets/brand/` are the only approved product marks. Do not create or use a circular replacement icon. Do not redraw, recolor or distort the approved icon.
- All clipboard data stays local. No account system, cloud sync, telemetry, ads, subscription, premium tier or paid feature.
- Image upload is a deliberate user action to the configured external provider; it is not cloud synchronization.
- Do not capture files, folders, ZIP files or file-manager drag/drop payloads as clipboard history items.
- Do not implement OCR, automatic sensitive-data blur or independent window capture.
- Screenshot capture supports any connected display. A single click captures the clicked display, and a drag selects a region within or across displays in native pixels. A one-click capture must not require a drag gesture.
- Screenshot annotations remain editable during the editing session and are flattened permanently into exported/copied/printed/uploaded output. No automatic blur or automatic redaction.
- Passwords are protected by a 4- or 6-digit PIN gate. Unlock expires 30 minutes after PIN entry (not after last use) and is invalidated by app/device restart. A local PIN reset destroys the local password vault; there is no PIN-recovery flow.
- Password entries are included in encrypted backups. Backup encryption uses a separate strong backup passphrase so backups can be moved to a new Windows installation. This is not PIN recovery; it is explicit restore from a separately protected backup.
- Clipboard-history consecutive duplicates merge into one item and increment a count. A duplicate copied after any different item creates a new history record; older records remain.
- Permanent library copies are independent copies. Editing/deleting one copy must not mutate another.
- Save As is the default screenshot save action. Quick Save is optional and disabled by default. Its default directory is `Pictures/TAKWED Clipboard Pro`.
- Image upload provider baseline: BasePic, subject to the documented release-gate review of current terms, privacy, quotas and API behavior. Do not send an expiry parameter; use the provider's default maximum retention behavior. Do not promise permanent retention.
- Project license: GPL-3.0-only. Trademark policy is separate.

## Security rules
- `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true` for renderer windows.
- Use a restrictive Content Security Policy. Never load remote code into privileged renderers.
- Expose narrow, typed, validated APIs through `contextBridge`; never expose raw `ipcRenderer`, `require`, filesystem, shell, or generic arbitrary IPC.
- Validate IPC sender, payload schema, size limits and authorization for every privileged operation.
- Clipboard reads, database operations, encryption, native hooks, file dialogs, printing and network uploads belong in trusted main/native layers, not React components.
- Never log clipboard content, passwords, PINs, backup passphrases, delete keys, image bytes or sensitive paths.
- Use asynchronous Electron `safeStorage` APIs on Windows for local machine/user-protected secret wrapping. Do not claim this protects against malware running as the same Windows user.
- Do not request administrator privileges for normal operation.
- External URLs must be validated and opened only after explicit user action.

## Engineering rules
- TypeScript strict mode. No `any` unless justified and isolated.
- Keep domain logic outside React components.
- Use migrations for every database schema change.
- Use repository/service boundaries and explicit domain types.
- Use stable IDs; do not use list indexes as persistent identity.
- All async operations need loading, success, empty, cancellation and failure states where applicable.
- All destructive actions need undo or confirmation according to the acceptance criteria.
- No placeholder buttons, dead links, fake charts, fabricated data or simulated success.
- Avoid unnecessary continuous animations, layout shifts, expensive blur and unbounded polling.
- Respect reduced-motion preferences.
- Add tests with every feature. Do not mark a phase complete because it compiles only.

## Required execution discipline
1. Inspect the existing repository before changing it. Preserve user work. The repository may contain an initial empty README; do not assume it is safe to overwrite without checking the working tree.
2. Build a Windows-native proof of concept for clipboard change notifications and Win+V interception before committing to the complete implementation.
3. Implement in the sequence in `docs/26_IMPLEMENTATION_ROADMAP.md`.
4. Keep `docs/28_RISKS_AND_OPEN_GATES.md` updated with evidence and decisions.
5. Run lint, typecheck, unit tests, integration tests, native-addon tests, packaging and manual Windows QA.
6. Update `docs/25_ACCEPTANCE_CRITERIA.md` and checklists with actual results. Never claim an untested feature works.
7. Keep the repository installable and buildable after every milestone.

## Definition of done
A feature is done only when its behavior, UI states, localization, accessibility, error handling, persistence, security, performance and automated/manual tests meet the relevant acceptance criteria. A screen is not complete merely because it renders.
