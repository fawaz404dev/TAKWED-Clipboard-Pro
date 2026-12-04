import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi } from '../shared/api'
import { actions } from '../shared/api'

function subscribe<T>(channel: string, callback: (value: T) => void) {
  const listener = (_event: Electron.IpcRendererEvent, value: T) => callback(value)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const methods = Object.fromEntries(
  Object.entries(actions).map(([method, channel]) => [method, (payload?: unknown) => ipcRenderer.invoke(channel, payload)]),
) as Pick<DesktopApi, keyof typeof actions>

const api: DesktopApi = {
  ...methods,
  onChanged: callback => subscribe('app:changed', callback),
  onHistoryChanged: callback => subscribe('app:history-changed', callback),
  onSettingsChanged: callback => subscribe('app:settings', callback),
  onShown: callback => subscribe('app:shown', callback),
  onPopupDismissed: callback => subscribe('app:popup-dismissed', callback),
  onMaximized: callback => subscribe('app:window-state', callback),
  onEditorClose: callback => subscribe('app:editor-close-request', callback),
  onCaptureSelection: callback => subscribe('capture:selection', callback),
  onNotice: callback => subscribe('app:notice', callback),
  onShortcutChord: callback => subscribe('shortcuts:chord', callback),
}
contextBridge.exposeInMainWorld('takwed', api)
