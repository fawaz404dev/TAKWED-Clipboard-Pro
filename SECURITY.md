# Security policy

TAKWED Clipboard Pro processes sensitive local content. Security reports should be handled privately, especially when they involve protected credentials, clipboard content, backup files, update integrity, or Windows privileges.

## Reporting a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/fawaz404dev/TAKWED-Clipboard-Pro/security/advisories/new) if it is enabled. Otherwise email **info@takwed.net** with the subject `TAKWED Clipboard Pro Security Report`. Please allow maintainers to investigate before sharing reproduction details publicly.

Include the following information where available.

- App version, installation source, Windows version and build, and relevant configuration.
- The affected operation, expected outcome, actual outcome, and impact on another user or on the local profile.
- A minimal reproduction with a disposable profile and synthetic values. A text description or redacted diagnostic summary is generally sufficient to start.
- Whether a workaround is available. Include a reproducible case with real-looking sample data only when it is clearly fictional.

Keep real credentials, clipboard records, personal screenshots, backup archives, signing keys, and other private artifacts out of the report. Maintainers aim to acknowledge and triage reports, coordinate a fix, and publish a release note or advisory when appropriate. Response time depends on severity and maintainership capacity.

## Threat model and security boundaries

- Electron renderers run with the sandbox and context isolation enabled. The application uses validated preload routes for privileged operations.
- The local vault protects ordinary app-level access through PIN authorization, encrypted credentials, and Windows-protected key storage. Malware running as the same Windows user remains outside the model. An authorized paste or copy transfers the selected value to the Windows clipboard.
- A separate backup passphrase protects portable versioned archives. Keep backups and their passphrases in separate storage. A local PIN reset removes the vault, so a known backup and passphrase are the recovery path.
- Explicit screenshot sharing transfers the flattened image to the configured provider. Anyone with its link can view it. Core clipboard, library, editor, and vault operations run locally.
- Update metadata is retrieved from GitHub. Use the release channel and artifact hashes published by the project. A locally self-signed test build and a release with a publicly trusted publisher chain serve different purposes.

The latest published release is the primary support target. Report issues in current previews that can affect the next release. [Privacy](docs/30_PRIVACY_AND_TELEMETRY.md) · [Vault security](docs/15_PASSWORD_VAULT_SECURITY.md) · [Release verification](docs/27_GITHUB_RELEASES.md)
