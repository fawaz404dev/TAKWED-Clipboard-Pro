# GitHub releases and repository maintenance

The source repository is [fawaz404dev/TAKWED-Clipboard-Pro](https://github.com/fawaz404dev/TAKWED-Clipboard-Pro). Keep `main` buildable. Use focused branches and pull requests for changes that affect data, security, or Windows integration. The [contributing guide](../CONTRIBUTING.md) describes review expectations.

## Source publication

Publish source, lockfiles, license notices, public documentation, and the [synthetic screenshot gallery](screenshots/README.md). Build caches, installed packages, temporary profiles, clipboard content, database files, backup archives, unpublished QA captures, secrets, and signing credentials belong outside history. Keep sample material fictional. Protect the default branch and require the Windows CI checks appropriate to the project.

## Build and verify a release

1. Match the app version in `package.json` to the intended version, and update the [changelog](../CHANGELOG.md). Describe the Windows x64 target and any tested builds or known constraints.
2. Use the pinned tools and install from `pnpm-lock.yaml`. Run lint, type checking, unit tests, native checks, and the selected Electron suite. Follow the [development guide](48_DEV_ENVIRONMENT.md).
3. Run `pnpm package:win` to build the NSIS installer. Verify a clean install and uninstall using a disposable Windows environment. Exercise upgrade and app-data preservation before distributing an update.
4. Check the signature and compute the SHA-256 on the final artifacts. Generate update metadata, blockmaps, checksums, the license inventory, and the SBOM for the exact files being distributed. Archive the QA evidence separately.
5. Use a matching Git tag when preparing the GitHub release. Attach the Windows x64 installer, checksum list, and relevant checksums or update metadata to [Releases](https://github.com/fawaz404dev/TAKWED-Clipboard-Pro/releases). Include the version, supported workflow, install notes, known limitations, and any backup or migration guidance.

The [release preparation workflow](../.github/workflows/release.yml) runs on manual dispatch and uploads workflow artifacts with read-only repository permissions. The maintainer publishes a public release after reviewing those artifacts and the [open release gates](28_RISKS_AND_OPEN_GATES.md).

## Signing and integrity verification

Production signing requires a trusted code-signing identity. Use a supported certificate provider or managed signing service and keep access outside Git. The local self-signed build verified the signing process. Use production signing settings that fail the build when no signature is applied, and confirm both the installed application and the NSIS installer. [Installer and signing details](44_INSTALLER_STARTUP_UPDATES.md) · [Code signing for Windows](https://www.electron.build/v26/docs/features/code-signing/code-signing-win/)

```powershell
Get-FileHash -Algorithm SHA256 .\release\takwed-clipboard-pro-0.1.1-x64.exe
Get-AuthenticodeSignature .\release\takwed-clipboard-pro-0.1.1-x64.exe
```

A timestamped signature still depends on a trusted publisher chain. Record the actual trust status in the release notes when distributing previews. Use the artifact built and checked for the release, since post-build edits can change the checksum or invalidate the signature.

## Update behavior

The current application uses GitHub release metadata for update checks. Clipboard contents and other user data stay out of update requests. Keep the app version, Git tag, installer name, and release metadata consistent. The [installer and update specification](44_INSTALLER_STARTUP_UPDATES.md) records the requirements for any download or install behavior added later.
