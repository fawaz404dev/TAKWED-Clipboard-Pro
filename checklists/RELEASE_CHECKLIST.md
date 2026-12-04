# Release Checklist

- [ ] All acceptance criteria pass.
- [ ] Native Win+V and clipboard tests run on supported Windows builds.
- [ ] Backup/restore and password vault security reviewed.
- [ ] BasePic terms, privacy, quota and API rechecked and dated.
- [ ] Font binaries and license notices included.
- [ ] GPL-3.0-only license and trademark policy present.
- [ ] Dependency/license report and SBOM generated.
- [ ] Windows x64 NSIS installer built and clean-installed.
- [ ] Upgrade and uninstall behavior tested; user data preserved by default.
- [ ] Checksums generated and verified.
- [ ] Code-signing status stated accurately.
- [ ] Release notes and known limitations written.
- [ ] No telemetry, secrets or user content included in release artifacts.

## Evidence for the unsigned 0.1.0 preview

- [x] Windows x64 NSIS build, fresh directory install, packaged app smoke test and uninstall.
- [x] BasePic terms, privacy, quota and API reviewed on 2026-12-02. Synthetic image upload, links and deletion exercised.
- [x] Ten source font families and original notices included.
- [x] SHA-256 checksums generated and compared with all listed files.
- [x] Windows dependency inventory, CycloneDX SBOM and pnpm audit generated.
- [x] Authenticode shows NotSigned. Release notes identify the package as unsigned.
- [ ] All compatibility, security, upgrade and public-release gates complete.
