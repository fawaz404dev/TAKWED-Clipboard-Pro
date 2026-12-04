# 44 — Installer, Startup and Updates

## Installer
Use electron-builder NSIS for Windows x64. Installer should:
- Use approved `app-icon.ico`.
- Offer per-user install by default; do not require administrator rights.
- Allow installation directory change.
- Create Start Menu shortcut; desktop shortcut may be optional.
- Register uninstall entry.
- Preserve user data during app update/uninstall unless user explicitly chooses data removal.
- Never bundle user database, backup files or secrets.

## Startup
Startup is off by default. Explicit opt-in from onboarding, Windows behavior settings or the tray registers the installed executable and `--startup-hidden`. A login launch initializes the native tray and background services without creating a workspace window. The NSIS uninstaller removes the app's per-user Run and StartupApproved values on actual removal. The upgrade path keeps them so existing approval is preserved.

## Updates
- GitHub Releases is the update source.
- Update checks are metadata-only and must not transmit user content.
- User can check manually; optional automatic check can be enabled in settings.
- Show release notes and version.
- Download and install only after user confirmation.
- Verify artifact integrity; signature verification is required when signed release artifacts are available.
- Never install an update if checksum/signature validation fails.

## Signing
Code-signing certificate is not assumed. If unavailable, release unsigned installer with honest notice. Do not claim Microsoft SmartScreen reputation. When certificate becomes available, store it in GitHub Actions secrets and sign in CI.

The December 4, 2026 Windows x64 test build uses local Authenticode SHA-256 with a DigiCert RFC 3161 timestamp. Both the application executable and the NSIS installer retain their signatures, and Windows detected modifications to temporary test copies. Clean installation, startup and tray checks, and uninstall passed. The self-signed test certificate has no public trust chain. Public distribution requires a trusted code-signing certificate or a configured managed signing service. [Release verification](27_GITHUB_RELEASES.md) · [Microsoft SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/using-signtool-to-sign-a-file)

## Uninstall
Offer two choices:
- Remove application but keep user data (default).
- Remove application and user data (explicit destructive option).
Explain that local backups outside the app profile are not removed.
