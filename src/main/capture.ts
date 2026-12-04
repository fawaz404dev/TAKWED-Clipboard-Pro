import { app, dialog, screen, type BrowserWindow, type Display } from 'electron'
import { mkdir, open, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import sharp, { type OverlayOptions } from 'sharp'
import type { RouteInput, UploadResult } from '../shared/api'
import type { CaptureBox, CaptureSelection, CaptureSession, Preferences } from '../shared/model'
import type { ClipboardCapture } from './clipboard'
import type { Media } from './media'
import type { Windows } from './windows'
import { AppFailure } from './failure'
import type { NativeBridge } from './native'
import { intersect, localBox, maxCapturePixels, screenExtent, selectionBounds, supportedCapture } from './capture-geometry'
import { snapshotDisplay } from './display-snapshot'

interface DisplayFrame {
  display:Display
  bounds:CaptureBox
  image:CaptureSession | null
}
interface Selection {
  overlays:Map<BrowserWindow,DisplayFrame>
  desktop:CaptureBox
  ready:boolean
  committing:boolean
}

export class Captures {
  private selecting: Selection | null = null
  private editing: CaptureSession | null = null
  private busy = false
  private uploadId: string | null = null
  private pendingUpload: AbortController | null = null
  private pendingPrint: AbortController | null = null

  constructor(
    private media: Media, private windows: Windows, private clipboardService: ClipboardCapture,
    private settings: () => Preferences, private quickDirectory: () => string,
    private upload: (bytes: Buffer, signal:AbortSignal) => Promise<UploadResult>,
    private labels: () => Record<string,string>,
    private bridge: NativeBridge | undefined,
  ) {}

  private store(png:Buffer,{width,height}:CaptureBox):CaptureSession {
    const id = randomUUID()
    this.media.images.set(id,png)
    return {id,url:'takwed://app/session/'+id+'.png',width,height}
  }

  private focusSelection(selection:Selection) {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const overlays = [...selection.overlays]
    const target = overlays.find(([,frame]) => frame.display.id === display.id)
      ?? overlays.find(([,frame]) => frame.image)
    target?.[0].focus()
  }

  async start() {
    if (this.selecting) {
      if (this.selecting.ready) this.focusSelection(this.selecting)
      return
    }
    if (this.busy) return
    if (this.editing) {
      this.windows.show('editor')
      return
    }
    this.busy = true
    const selection:Selection = {overlays:new Map(),desktop:{x:0,y:0,width:0,height:0},ready:false,committing:false}
    this.selecting = selection
    try {
      const frames:Array<{display:Display;bounds:CaptureBox;png?:Buffer}> = []
      for (const display of screen.getAllDisplays()) {
        const snapshot = await snapshotDisplay(display,this.bridge).catch(() => undefined)
        if (this.selecting !== selection) return
        frames.push(snapshot ? {display,...snapshot} : {display,bounds:screen.dipToScreenRect(null,display.bounds)})
      }
      if (!frames.some(frame => frame.png)) throw new AppFailure('CAPTURE_UNAVAILABLE',true)
      selection.desktop = screenExtent(frames.map(frame => frame.bounds))
      const readiness = frames.map(({display,bounds,png}) => {
        const window = this.windows.createOverlay(display.bounds)
        selection.overlays.set(window,{display,bounds,image:png ? this.store(png,bounds) : null})
        return new Promise<boolean>(resolve => {
          const timer = setTimeout(() => resolve(false),10_000)
          window.once('ready-to-show',() => { clearTimeout(timer); resolve(true) })
          window.once('closed',() => {
            clearTimeout(timer)
            resolve(false)
            if (selection.ready && this.selecting === selection) this.cancelSelection()
          })
        })
      })
      const ready = await Promise.all(readiness)
      if (this.selecting !== selection) return
      if (ready.some(value => !value)) throw new AppFailure('CAPTURE_UNAVAILABLE',true)
      selection.ready = true
      for (const window of selection.overlays.keys()) window.showInactive()
      this.focusSelection(selection)
    } catch {
      if (this.selecting !== selection) return
      this.cancelSelection()
      throw new AppFailure('CAPTURE_UNAVAILABLE',true)
    } finally {
      this.busy = false
    }
  }

  session(window:BrowserWindow) {
    return window === this.windows.get('editor') ? this.editing : this.selecting?.overlays.get(window)?.image ?? null
  }

  private selectionSource(input:RouteInput<'capture:region'>,window:BrowserWindow) {
    const selection=this.selecting
    const source=selection?.overlays.get(window)
    if (!selection?.ready || !source?.image || source.image.id !== input.id || !window.isVisible()) {
      throw new AppFailure('CAPTURE_UNAVAILABLE')
    }
    return {selection,source}
  }

  preview(input:RouteInput<'capture:preview'>,sender:BrowserWindow) {
    const {selection,source} = this.selectionSource(input,sender)
    if (selection.committing) return
    const region = input.drag ? selectionBounds(input.drag,source.bounds,selection.desktop) : null
    for (const [window,frame] of selection.overlays) {
      if (window.isDestroyed() || !frame.image) continue
      const intersection = region && intersect(region,frame.bounds)
      const preview:CaptureSelection | null = region && intersection ? {
        box:localBox(intersection,frame.bounds),width:region.width,height:region.height,origin:window === sender,
      } : null
      window.webContents.send('capture:selection',preview)
    }
  }

  async confirm(input:RouteInput<'capture:region'>,window:BrowserWindow) {
    const {selection,source} = this.selectionSource(input,window)
    if (selection.committing) return
    const box = input.drag ? selectionBounds(input.drag,source.bounds,selection.desktop) : source.bounds
    if (!supportedCapture(box)) throw new AppFailure('CAPTURE_TOO_LARGE')
    selection.committing = true
    try {
      const png = await this.renderSelection(selection,box,input.drag ? selection.overlays.values() : [source])
      if (!png || this.selecting !== selection) return
      this.editing = this.store(png,box)
      this.cancelSelection()
      try {
        this.windows.show('editor',true,source.display.workArea).once('closed',() => this.closeEditing())
      } catch (error) {
        this.closeEditing()
        throw error
      }
    } finally {
      selection.committing = false
    }
  }

  private async renderSelection(selection:Selection,box:CaptureBox,frames:Iterable<DisplayFrame>) {
    const tiles:OverlayOptions[] = []
    for (const frame of frames) {
      if (this.selecting !== selection) return
      const region = intersect(box,frame.bounds)
      if (!region) continue
      const png = frame.image && this.media.images.get(frame.image.id)
      if (!png) throw new AppFailure('CAPTURE_UNAVAILABLE',true)
      const left = region.x-frame.bounds.x
      const top = region.y-frame.bounds.y
      const fullTile = region.width === frame.bounds.width && region.height === frame.bounds.height
      const tile = fullTile ? png : await sharp(png,{limitInputPixels:maxCapturePixels})
        .extract({left,top,width:region.width,height:region.height}).png().toBuffer()
      if (region.width === box.width && region.height === box.height) return tile
      tiles.push({input:tile,left:region.x-box.x,top:region.y-box.y})
    }
    if (this.selecting !== selection) return
    if (!tiles.length) throw new AppFailure('CAPTURE_UNAVAILABLE')
    return sharp({create:{width:box.width,height:box.height,channels:4,background:'#00000000'}})
      .composite(tiles).png().toBuffer()
  }

  private closeEditing() {
    if (this.editing) this.media.images.delete(this.editing.id)
    this.editing = null
    this.uploadId = null
    this.cancelUpload()
    this.pendingPrint?.abort()
  }

  shutdown() {
    this.cancelSelection()
    this.closeEditing()
  }

  ownsUpload(id:string) {
    return !!this.editing && this.uploadId === id
  }

  async newCapture(id:string,window:BrowserWindow) {
    if (this.editing?.id !== id) throw new AppFailure('FORBIDDEN')
    const closed=new Promise<void>(resolve => window.once('closed',() => resolve()))
    this.windows.closeEditor()
    await closed
    this.windows.show('main')
    await this.start()
  }

  cancelSelection(sender?:BrowserWindow) {
    const selection = this.selecting
    if (!selection || (sender && !selection.overlays.has(sender))) return false
    this.selecting = null
    for (const [window,frame] of selection.overlays) {
      if (frame.image) this.media.images.delete(frame.image.id)
      if (!window.isDestroyed()) window.destroy()
    }
    return true
  }

  async export(input: RouteInput<'editor:export'>, window: BrowserWindow) {
    if (input.action !== 'upload' && input.action !== 'print') return this.renderExport(input,window)
    const pending=input.action === 'print' ? 'pendingPrint' : 'pendingUpload'
    if (this[pending]) throw new AppFailure(input.action === 'print' ? 'PRINT_FAILED' : 'UPLOAD_PROVIDER_ERROR',true)
    const controller=new AbortController()
    this[pending]=controller
    try {
      return await this.renderExport(input,window,controller.signal)
    } finally {
      this[pending]=null
    }
  }

  cancelUpload() {
    this.pendingUpload?.abort()
  }

  cancelPrint(id:string) {
    if (this.editing?.id !== id) throw new AppFailure('FORBIDDEN')
    this.pendingPrint?.abort()
  }

  private async renderExport(input:RouteInput<'editor:export'>,window:BrowserWindow,signal?:AbortSignal) {
    const editing = this.editing
    if (editing?.id !== input.id) throw new AppFailure('EDITOR_EXPORT_FAILED')
    if (input.action === 'upload' && input.bytes.byteLength > 50_000_000) throw new AppFailure('UPLOAD_TOO_LARGE')
    const prefs = this.settings()
    if (input.action === 'quick' && !prefs.quickSave) throw new AppFailure('FORBIDDEN')
    const image = sharp(input.bytes, { limitInputPixels: maxCapturePixels, failOn: 'error' })
    const metadata = await image.metadata()
    if (signal?.aborted) {
      if (input.action === 'print') return 'cancelled' as const
      throw new AppFailure('UPLOAD_CANCELLED')
    }
    if (metadata.format !== 'png' || metadata.width !== editing.width || metadata.height !== editing.height) {
      throw new AppFailure('EDITOR_EXPORT_FAILED')
    }
    const format = input.action === 'copy' || input.action === 'print' || input.action === 'upload' ? 'png' : input.format
    const encoded=format === 'png' ? image.png() : format === 'jpeg'
      ? image.flatten({background:'#ffffff'}).jpeg({quality:prefs.exportQuality})
      : image.webp({quality:prefs.exportQuality})
    const bytes = await encoded.toBuffer()
    if (input.action === 'copy') {
      await this.clipboardService.writePng(bytes,() => {
        if (this.editing !== editing || window.isDestroyed()) throw new AppFailure('EDITOR_EXPORT_FAILED')
      })
    } else if (input.action === 'upload') {
      if (!signal || signal.aborted) throw new AppFailure('UPLOAD_CANCELLED')
      const result=await this.upload(bytes,signal)
      if (this.editing?.id === input.id) this.uploadId=result.uploadId
      return result
    } else if (input.action === 'print') {
      if (!signal || signal.aborted) return 'cancelled' as const
      const id = randomUUID()
      this.media.images.set(id, bytes)
      try {
        if (!await this.media.print(id,window,signal)) return 'cancelled' as const
      } finally {
        this.media.images.delete(id)
      }
    } else {
      const stamp = new Date()
      const pad = (value: number) => String(value).padStart(2, '0')
      const base = `${prefs.exportPrefix}_${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())}_${pad(stamp.getHours())}-${pad(stamp.getMinutes())}-${pad(stamp.getSeconds())}`
      const extension = format === 'jpeg' ? 'jpg' : format
      if (input.action === 'quick') {
        const directory = this.quickDirectory()
        await mkdir(directory, { recursive: true })
        for (let suffix = 0; suffix < 999; suffix++) {
          const file = join(directory, base + (suffix ? '-' + pad(suffix) : '') + '.' + extension)
          const handle = await open(file, 'wx').catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'EEXIST') throw error
          })
          if (!handle) continue
          try {
            await handle.writeFile(bytes)
          } catch (error) {
            await handle.close()
            await unlink(file).catch(() => undefined)
            throw error
          }
          await handle.close()
          return 'done' as const
        }
        throw new AppFailure('SAVE_PATH_INVALID')
      }
      const result = await dialog.showSaveDialog(window, {
        title: this.labels().saveAs, defaultPath: join(app.getPath('pictures'), base + '.' + extension),
        filters: [{ name: format.toUpperCase(), extensions: [extension] }],
      })
      if (result.canceled || !result.filePath) return 'cancelled' as const
      const staging=result.filePath+'.'+randomUUID()+'.tmp'
      try {
        const handle = await open(staging,'wx')
        try {
          await handle.writeFile(bytes)
          await handle.sync()
        } finally {
          await handle.close()
        }
        await rename(staging,result.filePath)
      } catch {
        throw new AppFailure('SAVE_PERMISSION_DENIED')
      } finally {
        await unlink(staging).catch(() => undefined)
      }
    }
    return 'done' as const
  }
}

