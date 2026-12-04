# 20 — IPC Contracts and Preload API

## Rules
- Expose a fixed `window.takwed` API through `contextBridge`.
- Do not expose `ipcRenderer`, raw channel names, Node globals, filesystem, shell or generic `invoke(channel, payload)`.
- Every request and response has a TypeScript type and Zod runtime schema.
- Validate sender webContents, frame URL/origin, payload shape, item ownership and operation authorization.
- Enforce payload size limits; large images should use controlled file/blob handles or streaming, not base64 in IPC.
- Use typed `Result<T, AppError>` responses. Do not leak stack traces or sensitive values to renderer.

## API namespaces
### `app`
- `getVersion()`
- `getPlatformInfo()`
- `getHealthStatus()`
- `quit()`

### `window`
- `minimize()`
- `toggleMaximize()`
- `closeMainWindow()`
- `getWindowState()`
- `setQuickPasteVisibility(visible)`

### Quick Paste implementation

- `popupTarget()` returns the opening generation, native listener availability and optional shortcut category.
- `popupCredentials()` returns credential IDs and titles.
- `popupUnlock({generation,pin})` validates the active opening before PIN work and again before granting the session.
- `usePopupCredential({generation,id,mode})` accepts copy or paste for an authorized credential. It returns a clipboard outcome.
- `popupDelete({generation,scope,id,confirmed})` accepts one ordinary record ID and explicit confirmation.
- `popupInteraction({generation,active})` identifies an active nested dialog so ordinary blur does not dismiss it.

Popup copy, paste, save, move, duplicate and flag handlers require the live generation and focused window. Credential plaintext stays in the trusted process.

### `clipboard`
- `getCaptureStatus()`
- `pauseCapture()`
- `resumeCapture()`
- `getHistoryPage(query)`
- `getHistoryItem(id)`
- `pasteHistoryItem(id, mode)`
- `deleteHistoryItems(ids)`
- `clearHistory()`
- `saveHistoryItemToLibrary(id, categoryId)`

### `library`
- `listCategories(parentId)`
- `createCategory(input)`
- `updateCategory(id, patch)`
- `moveCategory(id, newParentId, sortIndex)`
- `duplicateCategory(id, destinationParentId)`
- `deleteCategory(id, deletePolicy)`
- `listItems(query)`
- `createItem(input)`
- `updateItem(id, patch)`
- `duplicateItem(id, destinationCategoryId)`
- `moveItems(ids, destinationCategoryId)`
- `deleteItems(ids)`
- `setFavorite(id, value)`
- `setPinned(id, value)`

### `vault`
- `getVaultStatus()`
- `setupPin(input)`
- `unlock(pin)`
- `lockNow()`
- `revealPassword(itemId)`
- `copyPassword(itemId)`
- `resetVault(confirmPhrase)`

Never return a password to renderer unless the UI flow requires it; prefer one-time copy/reveal tokens and short-lived secure response handling.

The Quick Paste window uses `popup:credentials` for IDs, titles and username availability. Its `popup:credential` action passes the credential ID, popup generation, copy/paste mode and selected field to the main process. The response contains only the delivery outcome.

### `backup`
- `createBackup(options)`
- `validateBackup(fileToken, passphrase)`
- `previewRestore(fileToken, passphrase)`
- `restoreBackup(fileToken, passphrase, mode, options)`
- `listBackupHistory()`

### `capture`
- `startCapture()`
- `cancelCapture()`
- `confirmRegion(rect)`
- `captureStatus()`

### `editor`
- `exportFlattenedImage(sessionId, format, options)`
- `copyFlattenedImage(sessionId)`
- `saveAs(sessionId, format)`
- `print(sessionId)`
- `upload(sessionId)`

### `uploads`
- `listUploadHistory(query)`
- `deleteRemoteUpload(id)`

### `settings`
- `getSettings(section)`
- `updateSettings(section, patch)`
- `resetSettings(section)`

### `shortcuts`
- `listBindings()`
- `recordBinding(actionId, accelerator)`
- `clearBinding(actionId)`
- `getWinVStatus()`

## Event subscriptions
Expose narrowly scoped event subscriptions for history changed, capture status, upload progress, backup progress, restore progress, notifications, update status and native-hook status. Subscriptions must return unsubscribe functions and be scoped to the active window. Never stream raw clipboard contents through global events.

## Error envelope
`{ ok: false, error: { code, messageKey, retryable, correlationId, safeDetails? } }`.
Messages are localized in renderer. `safeDetails` must never include secret payloads, file contents, PINs, passphrases or provider delete keys.
### Capture window messages

- `capture:session` returns the snapshot owned by the requesting overlay or the editor's current image.
- `capture:preview` and `capture:region` accept a snapshot ID and normalized drag endpoints. Main binds the ID to the sender window. The start lies inside the originating overlay. Pointer capture can carry the end beyond that overlay. Main bounds the reconstructed region by the physical desktop and validates the final output dimensions.
- `capture:selection` sends each overlay its own visible portion of the shared selection and the total pixel dimensions, with no pixel or filesystem payload.
- `capture:cancel` closes every overlay in the requesting window's session.


## Diagnostic correlation and event load

IPC keeps its role, origin and Zod validation. Operational errors can be correlated with the bounded diagnostics export using the existing correlation ID. The diagnostic entry uses the approved route and typed error code and excludes inputs. Clipboard-change broadcasts coalesce history-dependent renderer fetches in 60 ms windows. The SQLite capture still runs for each accepted notification. [Recovery architecture](ERROR_HANDLING_AND_RECOVERY_ARCHITECTURE.md)
