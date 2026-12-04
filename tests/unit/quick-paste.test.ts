import { EventEmitter } from 'node:events'
import { describe,expect,it,vi } from 'vitest'
import { QuickPaste } from '../../src/main/quick-paste'
import { AppFailure } from '../../src/main/failure'
import type { NativeBridge } from '../../src/main/native'
import type { Windows } from '../../src/main/windows'

class PopupWindow extends EventEmitter {
  visible = false
  focused = false
  isDestroyed = () => false
  isVisible = () => this.visible
  webContents = {send:vi.fn()}
  isFocused = () => this.focused
  showInactive = () => {this.visible=true}
  focus = () => {this.focused=true}
  hide = () => {
    this.visible=false
    if (this.focused) {
      this.focused=false
      this.emit('blur')
    }
  }
}

function fixture(pid=42) {
  const window = new PopupWindow()
  const windows = {
    get:() => window,
    show:vi.fn(() => {window.visible=true;window.focus();return window}),
  }
  const bridge = {
    rememberForeground:vi.fn(() => pid), restoreForeground:vi.fn(() => true),
    sequence:vi.fn(() => 12), ownsClipboard:(sequence:number):boolean => sequence===bridge.sequence(), pasteModifiersHeld:vi.fn(() => false),
    pasteTargetReady:vi.fn(() => true), pasteForeground:vi.fn(() => true),
  }
  const manual = vi.fn()
  const controller = new QuickPaste(windows as unknown as Windows,bridge as unknown as NativeBridge,manual)
  const use = (write:(guard:()=>void)=>Promise<number|null>, paste=true, authorize?:()=>void, generation=controller.state().generation) =>
    controller.use(window as unknown as Parameters<QuickPaste['use']>[0],generation,paste,write,authorize)
  const write = async (guard:()=>void) => {guard();return 12}
  return {window,windows,bridge,manual,controller,use,write}
}

describe('Quick Paste targeting and cancellation',() => {
  it('reuses the popup but rejects an action from an earlier opening',async () => {
    const {controller,windows,bridge,use,write} = fixture()
    controller.show()
    const previous = controller.state().generation
    controller.show()
    expect(windows.show).toHaveBeenCalledTimes(1)
    controller.dismiss()
    controller.show('category')
    expect(controller.state().generation).toBeGreaterThan(previous)
    await expect(use(write,true,undefined,previous)).rejects.toMatchObject({code:'CLIPBOARD_UNAVAILABLE'})
    expect(bridge.pasteForeground).not.toHaveBeenCalled()
  })

  it('copies without injecting, then hides before restoring and dispatches once',async () => {
    const {controller,window,bridge,use,write} = fixture()
    controller.show()
    await expect(use(write,false)).resolves.toBe('copied')
    expect(bridge.restoreForeground).not.toHaveBeenCalled()
    expect(window.visible).toBe(true)
    bridge.restoreForeground.mockImplementation(() => {expect(window.visible).toBe(false);return true})
    await expect(use(write)).resolves.toBe('pasted')
    expect(bridge.pasteForeground).toHaveBeenCalledExactlyOnceWith(12)
    expect(window.visible).toBe(false)
  })

  it('keeps the manual fallback visible when restoration is denied',async () => {
    const {controller,window,bridge,use,write,manual} = fixture()
    controller.show()
    bridge.restoreForeground.mockReturnValue(false)
    await expect(use(write)).resolves.toBe('manual')
    expect(window.visible).toBe(true)
    expect(window.focused).toBe(false)
    expect(manual).toHaveBeenCalledTimes(1)
    expect(bridge.pasteForeground).not.toHaveBeenCalled()
  })

  it('refuses concurrent requests and cancels a write when focus leaves',async () => {
    const {controller,window,bridge,use,write} = fixture()
    controller.show()
    let release!: () => void
    const delayed = new Promise<void>(resolve => {release=resolve})
    const first = use(async guard => {await delayed;return write(guard)})
    await expect(use(write)).rejects.toMatchObject({code:'CLIPBOARD_UNAVAILABLE'})
    window.focused=false
    window.emit('blur')
    release()
    await expect(first).rejects.toMatchObject({code:'CLIPBOARD_UNAVAILABLE'})
    expect(bridge.pasteForeground).not.toHaveBeenCalled()
  })

  it('rejects a changed clipboard and a revoked vault session before dispatch',async () => {
    const {controller,bridge,use,manual,write} = fixture()
    controller.show()
    bridge.restoreForeground.mockImplementation(() => {bridge.sequence.mockReturnValue(13);return true})
    await expect(use(write)).rejects.toMatchObject({code:'CLIPBOARD_UNAVAILABLE'})
    expect(manual).not.toHaveBeenCalled()
    controller.dismiss()
    controller.show()
    bridge.sequence.mockReturnValue(12)
    let unlocked = true
    bridge.restoreForeground.mockImplementation(() => {unlocked=false;return true})
    await expect(use(write,true,() => {if (!unlocked) throw new AppFailure('VAULT_LOCKED')}))
      .rejects.toMatchObject({code:'VAULT_LOCKED'})
    expect(bridge.pasteForeground).not.toHaveBeenCalled()
  })

  it('preserves a nested interaction on blur and clears the old automatic target',async () => {
    const {controller,window,bridge,use,write} = fixture()
    controller.show()
    const {generation} = controller.state()
    controller.setInteraction(generation,true)
    window.focused=false
    window.emit('blur')
    expect(window.visible).toBe(true)
    controller.show('another-category')
    expect(controller.state().generation).toBe(generation)
    await expect(use(write)).resolves.toBe('manual')
    expect(bridge.pasteForeground).not.toHaveBeenCalled()
  })
})
