import type { BrowserWindow } from 'electron'
import { setTimeout as delay } from 'node:timers/promises'
import { AppFailure } from './failure'
import type { NativeBridge } from './native'
import type { Windows } from './windows'

export type PasteResult = 'copied' | 'pasted' | 'manual'

export class QuickPaste {
  private generation = 0
  private opening?: { category: string | null; generation: number; hasTarget: boolean; nested: boolean }
  private committing = false
  private restoring = false
  private observed?: BrowserWindow

  constructor(private windows: Windows, private bridge: NativeBridge | undefined, private onManual: () => void) {}

  show(category: string | null = null, captureTarget = true) {
    if (this.committing) return
    const popup = this.windows.get('popup')
    if (this.opening && (this.opening.category === category || this.opening.nested) && popup) {
      if (popup.isVisible()) popup.focus()
      return
    }
    const hasTarget = this.opening?.hasTarget ?? (captureTarget && Boolean(this.bridge?.rememberForeground()))
    this.opening = {category,generation:++this.generation,hasTarget,nested:false}
    const window = this.windows.show('popup')
    if (window === this.observed) return
    this.observed = window
    // Renderer dialogs and popovers share this HWND. A native blur means focus left it.
    window.on('blur',() => {
      if (this.restoring) return
      if (this.opening?.nested && !this.committing) this.opening.hasTarget = false
      else this.dismiss()
    })
    window.on('closed',() => { this.observed=undefined; this.opening=undefined })
  }

  state() {
    const opening = this.opening
    if (!opening) throw new AppFailure('FORBIDDEN')
    return {category:opening.category,generation:opening.generation}
  }

  check(window: BrowserWindow, generation?: number) {
    if (!this.opening || this.opening.generation !== generation || window.isDestroyed() || !window.isVisible() || !window.isFocused()) {
      throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
    }
  }

  setInteraction(generation: number, active: boolean) {
    if (this.opening?.generation === generation) this.opening.nested = active
  }

  dismiss(restore = false) {
    const window = this.windows.get('popup')
    const wasOpen = Boolean(this.opening)
    const shouldRestore = restore && this.opening?.hasTarget && window?.isFocused() && !this.committing
    this.opening = undefined
    window?.hide()
    if (wasOpen && window && !window.isDestroyed()) window.webContents.send('app:popup-dismissed')
    if (shouldRestore) this.bridge?.restoreForeground()
  }

  async use(window: BrowserWindow, generation: number | undefined, paste: boolean,
    write: (guard: () => void) => Promise<number | null>, authorize?: () => void): Promise<PasteResult> {
    if (this.committing) throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
    const guard = () => { this.check(window,generation); authorize?.() }
    guard()
    this.committing = true
    try {
      const sequence = await write(guard)
      const bridge = this.bridge
      if (bridge && sequence !== null && !bridge.ownsClipboard(sequence)) throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
      if (!paste) return 'copied'
      if (bridge && sequence !== null && this.opening?.hasTarget && this.canContinue(generation,sequence) && window.isFocused()) {
        // Shift+Enter and a newly released global shortcut may still hold modifiers.
        for (let retry=0; retry<10 && bridge.pasteModifiersHeld(); retry++) {
          await delay(25)
          if (!this.canContinue(generation,sequence) || !window.isFocused()) break
        }
        if (this.canContinue(generation,sequence) && window.isFocused() && !bridge.pasteModifiersHeld()) {
          authorize?.()
          this.restoring = true
          window.hide()
          if (bridge.restoreForeground()) {
            for (let retry=0; retry<8 && this.canContinue(generation,sequence) && !bridge.pasteTargetReady(sequence); retry++) {
              await delay(16)
            }
            if (this.canContinue(generation,sequence)) {
              authorize?.()
              if (bridge.pasteForeground(sequence)) {
                this.dismiss()
                return 'pasted'
              }
            }
          }
        }
      }
      if (bridge && sequence !== null && !bridge.ownsClipboard(sequence)) throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
      if (this.opening && this.opening.generation === generation) {
        // The fallback remains visible. A new action must use a newly captured target.
        this.opening.hasTarget = false
        if (!window.isDestroyed() && !window.isVisible()) window.showInactive()
      }
      this.onManual()
      return 'manual'
    } finally {
      if (this.restoring && this.opening?.generation === generation && !window.isDestroyed() && !window.isVisible()) {
        window.showInactive()
      }
      this.restoring = false
      this.committing = false
    }
  }

  private canContinue(generation: number | undefined, sequence: number) {
    return this.opening?.generation === generation && this.bridge?.ownsClipboard(sequence)
  }
}
