# 15 — Password Vault and Security Design

## Product rules
- PIN length: 4 or 6 numeric digits.
- Recommended/default selection: 6 digits.
- Successful PIN entry unlocks the vault for exactly 30 minutes measured from the time of entry.
- Repeated use does not extend the deadline.
- App restart or Windows restart always locks the vault.
- Manual Lock Now locks immediately.
- Forgotten PIN has no reset/recovery mechanism. Local reset destroys all local password entries and the local vault key.
- Password entries are included in encrypted backups; backup restore uses a separate strong backup passphrase.

## Threat model and honest guarantees
The PIN is an application access gate, not a substitute for a high-entropy encryption secret. A 4/6-digit PIN has low entropy. Use a random vault key and OS-protected key wrapping; never derive the only encryption key from the PIN. Electron `safeStorage` on Windows uses DPAPI and protects data against other Windows users on the same machine, but does not protect against malware already running as the same Windows user. State this accurately in help/security documentation.

## Key architecture
1. Generate a random 256-bit vault master key.
2. Wrap the local key using asynchronous Electron `safeStorage`/DPAPI and store the wrapped result in the local app profile.
3. Maintain a PIN verifier and KDF metadata for application authorization; use a memory-hard KDF for verifier handling and progressive attempt throttling. Do not store the PIN itself.
4. Keep the unwrapped vault key only in trusted main-process memory after PIN authorization.
5. Encrypt password fields with authenticated encryption using per-record nonce and key version. Do not expose key material to renderer.
6. On lock/expiry/restart, invalidate the authorization session, release references and best-effort zeroize buffers.

The implementation must be reviewed by a security engineer before release. Do not invent cryptographic primitives or home-roll algorithms.

## Backup compatibility
A portable backup must include password vault data encrypted under a separate user-chosen backup passphrase. The backup contains sufficient wrapped vault material to reconstitute the vault on a new Windows installation after the backup passphrase is verified. On restore, rewrap the restored vault key using the new machine's DPAPI and allow the user to set a new PIN.

This is not a PIN recovery feature: resetting the local PIN without a backup still destroys local password access. An existing encrypted backup can restore its contents only if the backup file and its separate passphrase are available.

## Password UI rules
- Never put plaintext password in normal list DOM or search index.
- Reveal action requires PIN and has a visible timed session indicator.
- Copy/paste password actions require PIN when session is locked.
- Username may be shown/copied without PIN unless user chooses to protect it too.
- Auto-hide revealed password after a short display period or when leaving the detail view.
- Avoid clipboard history recapturing app-originated password copy. Mark the app write and suppress capture.
- Offer “Clear password from clipboard” after a user-configurable short delay only if safe and without overwriting a newer clipboard item. This must be opt-in and must verify sequence number before clearing.

## PIN attempt controls
- Progressive delay after repeated failures.
- No indefinite lockout that can permanently strand a legitimate user.
- Do not reveal whether a credential exists before successful authorization if it would leak sensitive information.
- No remote PIN validation and no account sign-in.

## Destructive reset flow
Show a clear warning that local password entries and the local vault key will be destroyed and cannot be restored by the PIN reset itself. Require the exact localized confirmation phrase in the dialog and validate it in IPC. Keep all non-password content intact. Do not send deleted secrets to Recycle Bin or logs.

## Security tests
- Inspect database and logs for plaintext password leakage.
- Attempt direct IPC calls from renderer to reveal passwords.
- Verify expired session at 30 minutes from entry even after recent use.
- Verify restart locks.
- Verify reset deletes local vault.
- Verify backup restore requires separate passphrase and creates new PIN gate.
- Verify wrong PIN throttling and no secret timing oracle beyond normal error handling.
