# 42 — Core State Machines

## Clipboard monitor
`stopped → initializing → listening → paused → listening → stopping → stopped`
Error path: `listening → degraded → retrying → listening` or `unavailable`. The UI exposes status and never claims capture is active when native listener is not registered.

## Quick Paste
`closed → opening → ready → searching/browsing → itemSelected → pasting → closed`
Fallback: `pasting → focusDenied → clipboardReady → closedWithHint`. Password action inserts `pinRequired` before `itemSelected/pasting`.

## Password session
`unconfigured → setup → locked → authenticating → unlocked(until fixed expiry) → locked`
Restart always transitions to locked. Use absolute expiry timestamp from successful entry; activity does not extend it. `resetting → destroyed → unconfigured` after explicit confirmation.

## Backup
`idle → snapshotting → packaging → encrypting → verifying → completed`
Failure: `any active → cancelling/cancelled` or `failed`; source DB remains untouched. Use temporary output and atomic rename.

## Restore
`idle → selecting → validating → passphraseRequired → preview → rollbackSnapshot → restoring → verifying → committed`
Failure before commit: `rollingBack → failedWithOriginalPreserved`. App restart checks restore journal.

## Screenshot capture
`idle → capturingPrimaryDisplay → overlayReady → selectingRegion/fullClick → croppedOrFull → editorReady`
Cancel: `overlayReady/selectingRegion → cancelled → idle`. Any failure returns to main app without losing prior data.

## Editor session
`loading → editing → exporting/copying/printing/uploading → editing`
Session close: `editing → confirmDiscardIfDirty → closed`. Export never destroys editable session. Flattened output is immutable snapshot.

## Upload
`idle → privacyNoticeIfFirstTime → preparing → uploading → success`
Failure: `uploading → failed(retryable/nonRetryable) → retrying`. No hidden auto retry that could create duplicate remote uploads; user confirms retry after ambiguous timeout.

## Update
`idle → checking → available → userConsent → downloading → verifying → readyToInstall → installOnRestart`
Failure preserves current installed version. Hash/signature mismatch is a hard stop.
