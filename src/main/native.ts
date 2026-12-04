import { app } from 'electron'
import { join } from 'node:path'

type NativeEvent = 'clipboard' | 'quick-paste' | 'capture'

interface PasswordRevealPresentation {
  title:string
  notice:string
  label:string
  hide:string
  remaining:string
  secondsUnit:string
  password:string
  rtl:boolean
  dark:boolean
  durationMs:number
}

export interface NativeBridge {
  start(callback: (event: NativeEvent, sequence: number, foregroundUnchanged?: boolean) => void): boolean
  stop(): void
  sequence(): number
  ownsClipboard(sequence: number): boolean
  clipboardHasFiles(): boolean
  clipboardOwner(): string | null
  setWinV(enabled: boolean): boolean
  setPrintScreen?(enabled: boolean): boolean
  startupEntry?(): {path:string;args:string[]} | null
  resetShortcutInput?(): void
  rememberForeground(): number
  restoreForeground(): boolean
  pasteModifiersHeld(): boolean
  pasteTargetReady(sequence: number): boolean
  pasteForeground(sequence: number): boolean
  captureDisplay?(x:number,y:number,width:number,height:number): Promise<Electron.Rectangle & {pixels:Buffer}>
  showPasswordReveal?(owner:Buffer,presentation:PasswordRevealPresentation,closed:()=>void):boolean
  hidePasswordReveal?():void
  registerInterfaceFonts?(regularPath:string,boldPath:string):void
}

export function loadNative(): NativeBridge | undefined {
  if (process.platform !== 'win32' || process.arch !== 'x64') return
  const root = app.isPackaged ? process.resourcesPath : app.getAppPath()
  const path = app.isPackaged
    ? join(root, 'takwed_native.node')
    : join(root, 'native', 'build', 'Release', 'takwed_native.node')
  try {
    // Runtime path selects the loose Node-API binary in development and packaging.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const bridge = require(path) as NativeBridge
    if (typeof bridge.ownsClipboard !== 'function' || typeof bridge.pasteTargetReady !== 'function' ||
      typeof bridge.pasteModifiersHeld !== 'function') return undefined
    return bridge
  } catch {
    return undefined
  }
}
