# Security QA Checklist

- [ ] Renderer has no Node integration.
- [ ] Context isolation and sandbox are enabled.
- [ ] CSP is restrictive; no remote code in privileged renderer.
- [ ] IPC sender and payload schemas are validated.
- [ ] Passwords are encrypted at rest and excluded from FTS/logs/diagnostics.
- [ ] PIN session expires 30 minutes from entry.
- [ ] Restart locks vault.
- [ ] PIN reset destroys local vault and is confirmed.
- [ ] Backup passphrase is separate and required for password backups.
- [ ] Backup encryption is authenticated and streamed.
- [ ] Restore failure rolls back.
- [ ] Native hook only observes Win+V and does not log keystrokes.
- [ ] Upload only occurs on explicit click.
- [ ] BasePic privacy notice is shown and metadata stripped.
- [ ] No telemetry, analytics, ad SDKs or cloud sync.
