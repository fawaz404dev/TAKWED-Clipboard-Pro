import { app, BrowserWindow, nativeImage, nativeTheme, screen } from 'electron'
import { join } from 'node:path'
import type { View } from '../shared/model'

type Placement = { bounds: Electron.Rectangle; maximized: boolean }

const content = (view: View) => `takwed://app/index.html?view=${view}`

export class Windows {
  private active = new Map<Exclude<View,'overlay'>, BrowserWindow>()
  private overlays = new Set<BrowserWindow>()
  private closingEditor = false
  private lastMainRecovery = -Infinity

  constructor(private isQuitting: () => boolean, private assetPath: string, private onMainHidden:()=>void,
    private placement: {load:() => Placement | undefined;save:(value:Placement) => void},
    private onRendererFailure:(view:View,reason:string,recovering:boolean) => void) {}

  role(window: BrowserWindow) {
    if (this.overlays.has(window)) return 'overlay'
    for (const [view, active] of this.active) if (active === window) return view
  }

  get(view: Exclude<View,'overlay'>) {
    const window = this.active.get(view)
    return window && !window.isDestroyed() ? window : undefined
  }

  show(view: Exclude<View,'overlay'>, visible = true, editorArea?:Electron.Rectangle) {
    const existing = this.get(view)
    if (existing) {
      if (visible) {
        if (view === 'popup' && !existing.isVisible()) existing.setBounds(this.popupBounds())
        if (view === 'popup' && existing.webContents.isLoadingMainFrame()) return existing
        if (existing.isMinimized()) existing.restore()
        existing.show()
        existing.focus()
        existing.webContents.send('app:shown')
      }
      return existing
    }

    const saved = view === 'main' ? this.placement.load() : undefined
    const area = saved ? screen.getDisplayMatching(saved.bounds).workArea : undefined
    const restored = area && saved ? {
      width:Math.min(saved.bounds.width,area.width),height:Math.min(saved.bounds.height,area.height),
      x:Math.max(area.x,Math.min(saved.bounds.x,area.x+area.width-Math.min(saved.bounds.width,area.width))),
      y:Math.max(area.y,Math.min(saved.bounds.y,area.y+area.height-Math.min(saved.bounds.height,area.height))),
    } : undefined
    const editorBounds = view === 'editor' && editorArea ? {
      width:Math.min(1232,editorArea.width),height:Math.min(800,editorArea.height),
      x:editorArea.x+Math.max(0,Math.floor((editorArea.width-1232)/2)),
      y:editorArea.y+Math.max(0,Math.floor((editorArea.height-800)/2)),
      minWidth:Math.min(820,editorArea.width),minHeight:Math.min(580,editorArea.height),
    } : undefined
    const geometry = view === 'popup' ? this.popupBounds()
      : editorBounds ? editorBounds
      : { width: 1232, height: 800, ...restored, minWidth: 820, minHeight: 580 }
    return this.create(view,geometry,visible,!!saved?.maximized)
  }

  createOverlay(bounds:Electron.Rectangle) {
    return this.create('overlay',bounds,false,false)
  }

  private create(view:View,geometry:Electron.BrowserWindowConstructorOptions,visible:boolean,maximized:boolean) {
    const overlay = view === 'overlay'
    const popup = view === 'popup'
    const win = new BrowserWindow({
      ...geometry,
      show: false,
      frame: false,
      ...(overlay ? { fullscreen:true, thickFrame:false, backgroundColor:'#071426' }
        : { backgroundColor: nativeTheme.shouldUseDarkColors ? '#071426' : '#F5F8FD' }),
      alwaysOnTop: overlay || popup,
      resizable: !overlay && !popup,
      maximizable: !overlay && !popup,
      minimizable: !overlay && !popup,
      skipTaskbar: overlay || popup,
      autoHideMenuBar: true,
      icon: nativeImage.createFromPath(join(this.assetPath, 'app-icon.ico')),
      title: 'TAKWED Clipboard Pro',
      webPreferences: {
        preload: join(app.getAppPath(), 'dist', 'preload', 'index.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webviewTag: false,
        spellcheck: false,
        devTools: !app.isPackaged,
      },
    })
    if (overlay) {
      this.overlays.add(win)
      win.setAlwaysOnTop(true,'screen-saver')
    } else this.active.set(view, win)
    win.webContents.on('render-process-gone',(_event, {reason}) => {
      if (win.isDestroyed() || this.isQuitting()) return
      const now = performance.now()
      const recovering = view === 'main' && win.isVisible() && !win.isMinimized() && now - this.lastMainRecovery >= 30_000
      if (recovering) this.lastMainRecovery = now
      win.destroy()
      this.onRendererFailure(view,reason,recovering)
      if (recovering) setImmediate(() => {
        if (!this.isQuitting() && !this.get('main')) this.show('main')
      })
    })
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', event => event.preventDefault())
    win.webContents.on('will-attach-webview', event => event.preventDefault())
    if (view === 'main') {
      let timer: NodeJS.Timeout | undefined
      const save = () => {
        if (timer) clearTimeout(timer)
        if (!win.isDestroyed() && !win.isMinimized()) this.placement.save({bounds:win.getNormalBounds(),maximized:win.isMaximized()})
      }
      const schedule = () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(save,280)
      }
      win.on('resize',schedule)
      win.on('move',schedule)
      win.on('maximize',schedule)
      win.on('unmaximize',schedule)
      win.once('closed',() => clearTimeout(timer))
      win.on('close',event => {
        save()
        if (!this.isQuitting()) {
          event.preventDefault()
          win.hide()
          this.onMainHidden()
        }
      })
    }
    if (view === 'editor') win.on('close',event => {
      if (this.closingEditor || this.isQuitting()) return
      event.preventDefault()
      win.webContents.send('app:editor-close-request')
    })
    win.on('closed', () => {
      if (overlay) this.overlays.delete(win)
      else if (this.active.get(view) === win) this.active.delete(view)
      if (view === 'editor') this.closingEditor = false
    })
    win.on('maximize', () => win.webContents.send('app:window-state', true))
    win.on('unmaximize', () => win.webContents.send('app:window-state', false))
    win.once('ready-to-show', () => {
      if (visible && !win.isDestroyed()) {
        if (maximized) win.maximize()
        win.show()
      }
    })
    void win.loadURL(content(view)).catch(() => {
      if (win.isDestroyed()) return
      win.destroy()
      if (!this.isQuitting()) this.onRendererFailure(view,'load-failed',false)
    })
    return win
  }

  private popupBounds() {
    const {x,y,width,height} = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    const popupWidth = Math.min(506, width)
    const popupHeight = Math.min(568, height)
    return {width:popupWidth,height:popupHeight,x:x+Math.floor((width-popupWidth)/2),y:y+Math.floor((height-popupHeight)/2)}
  }

  repositionPopup() {
    const popup = this.get('popup')
    if (popup?.isVisible()) popup.setBounds(this.popupBounds())
  }

  broadcast(channel: string, value?: unknown) {
    for (const window of [...this.active.values(),...this.overlays]) {
      if (!window.isDestroyed()) window.webContents.send(channel, value)
    }
  }

  closeEditor() {
    const editor=this.get('editor')
    if (!editor) return
    this.closingEditor = true
    editor.close()
  }
}
