# Contributing to TAKWED Clipboard Pro

TAKWED welcomes focused fixes, accessibility improvements, tests, translations, and documentation. Start with the [product boundaries](docs/40_PRODUCT_BOUNDARIES.md), [architecture](docs/11_ARCHITECTURE.md), and [Code of Conduct](CODE_OF_CONDUCT.md). Discuss changes to storage, encryption, network behavior, or Windows hooks before starting a large implementation.

## Open an issue

- Search existing issues and identify the affected app version, Windows build, display scaling, interface language, and theme where relevant.
- Give the shortest steps that reproduce the behavior. Include the expected result, the actual result, and whether it also happens in a fresh profile.
- Use fictional text and images. If capture, backup, or focus is involved, describe the shape of the data and the relevant Windows settings. For security concerns, use the private channels in [SECURITY.md](SECURITY.md).
- For a feature request, explain the workflow and why existing actions fall short. Include how it should behave offline and with keyboard-only navigation when relevant.

## Work locally

Follow the [development guide](docs/48_DEV_ENVIRONMENT.md) on Windows x64. The pinned toolchain is Node.js 24.23.0 and pnpm 10.34.9. Keep user profiles, signing credentials, build directories, and private screenshots outside the change.

```powershell
pnpm install --frozen-lockfile
pnpm prepare:desktop
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm test:native
pnpm test:e2e
```

Run the most relevant tests while editing. Electron tests use a separate temporary profile. Fixtures involving the real clipboard, Windows activation, or a live upload have separate opt-in test procedures. Before sharing a screenshot, confirm that it came from a synthetic profile and contains no identifiable clipboard content, filesystem paths, or secrets.

## Implementation expectations

| Change | Evidence to include |
| --- | --- |
| UI or interaction | English/LTR and Arabic/RTL, Light and Dark, keyboard focus, narrow windows where relevant, and reduced motion. Put strings in the locale resources. |
| Windows hooks or paste | Registration failure, unregistration, shutdown, focus ownership, and Windows fallback behavior. Global shortcuts must remain scoped to the documented actions. |
| Clipboard, retention, or storage | Data types, duplicate grouping, existing profiles, interruption handling, and transaction boundaries. Schema changes require a migration. |
| Vault, backup, or IPC | Authorization, validation, safe errors, cancellation, and compatibility. Preserve the Electron main/preload/renderer trust boundary. |
| Dependencies or assets | Source, license, notices, and a clear reason for introducing the dependency or asset. Use the approved product marks. |

## Submit a pull request

Use a descriptive title and explain what changes for users. Include exact commands and outcomes for the checks you ran. Document any skipped hardware or operating-system checks with the reason. Keep the diff scoped so reviewers can see behavior changes, fixtures, and migration impacts together. Pull requests are reviewed for correctness, security, localization, and maintainability.

By submitting a contribution, you confirm that you may distribute it under the repository's [GPL-3.0-only license](LICENSE). Existing dependencies and assets keep their own notices. [Third-party notices](THIRD_PARTY_NOTICES.md) · [Trademark policy](TRADEMARK_POLICY.md)
