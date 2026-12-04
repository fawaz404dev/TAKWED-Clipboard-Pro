import { clipboard, ClipboardItem } from 'electron'
import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { domainToASCII } from 'node:url'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { AppFailure } from './failure'
import type { Blobs } from './blobs'
import type { NativeBridge } from './native'
import type { Payload, Records } from './records'
import type { Settings } from './settings'
import defaults from '../../config/default-settings.json'

const unsupported = /(?:filegroupdescriptor|filecontents|filenamew?|cf_hdrop|shell idlist array|preferred dropeffect|application\/x-qt-windows-mime)/i
const fileUri = /(?:^|[\r\n])\s*file:\/\//i

export function asWebUrl(text: string) {
  try {
    const url = new URL(text.trim())
    if (/^https?:$/.test(url.protocol) && url.hostname && domainToASCII(url.hostname) && !url.username && !url.password) {
      return url.href
    }
  } catch {
    // Plain text is preserved by the caller.
  }
  return null
}

export class ClipboardCapture {
  private stamp: number | null = null
  private latest: number | null = null
  private handled: number | null = null
  private writing = false
  private scheduled = false
  private ownSequence: number | null = null

  constructor(
    private bridge: NativeBridge | undefined,
    private settings: Pick<Settings, 'get'>,
    private records: Records,
    private blobs: Blobs,
    private changed: () => void,
    private failed: (key: string) => void,
  ) {}

  lastEvent() {
    return this.stamp
  }

  observe(sequence: number) {
    this.stamp = Date.now()
    if (sequence === this.latest) return
    if (this.latest !== this.handled) this.records.interrupt()
    this.latest = sequence
    this.schedule()
  }

  private schedule() {
    if (this.scheduled || this.writing || this.latest === this.handled) return
    this.scheduled = true
    void this.drain()
  }

  private async drain() {
    try {
      while (this.latest !== this.handled) {
        const sequence = this.latest
        if (sequence === null || this.writing) return
        this.handled = sequence
        if (sequence === this.ownSequence || this.settings.get().paused) {
          this.records.interrupt()
          continue
        }
        this.ownSequence = null
        try {
          const captured = await this.read(sequence)
          if (!captured || this.latest !== sequence || !this.canCapture(sequence)) {
            this.records.interrupt()
            continue
          }
          if (captured.image) {
            const { bytes, width, height } = captured.image
            captured.payload.blobHash = this.blobs.put(bytes, width, height)
          }
          const fingerprint = createHash('sha256').update(JSON.stringify(captured.payload)).digest('hex')
          this.records.capture(captured.payload,fingerprint,this.settings.get().historyDays,captured.source)
          this.changed()
        } catch (error) {
          this.records.interrupt()
          this.failed(error instanceof AppFailure ? error.code : 'CLIPBOARD_UNAVAILABLE')
        }
      }
    } finally {
      this.scheduled = false
    }
  }

  private canCapture(sequence: number) {
    return this.ownSequence !== sequence && !this.writing && !this.settings.get().paused && this.bridge?.sequence() === sequence
  }

  private async read(sequence: number) {
    for (const backoff of [0, 18, 55]) {
      if (backoff) await delay(backoff)
      if (!this.bridge || !this.canCapture(sequence) || this.bridge.clipboardHasFiles()) return
      const owner = this.bridge.clipboardOwner()
      const source = owner && /^[^\\/:*?"<>|\r\n]{1,100}\.exe$/i.test(owner) ? owner : null
      if (source && this.settings.get().excludedApps.some(item => item.toLowerCase() === source.toLowerCase())) return
      const items = await clipboard.read()
      if (!items.length) continue
      if (items.some(item => item.types.some(format => format === 'text/uri-list' || unsupported.test(format)))) return
      const content = await this.readSupported(items)
      if (content) return { ...content, source }
    }
  }

  private async readSupported(items: Electron.ClipboardItem[]) {
    const read = async <T extends string>(type: T) => {
      const item = items.find(entry => entry.types.includes(type))
      return item ? item.getType(type) : undefined
    }
    const type = items.flatMap(item => item.types).find(format => /^image\/(?:png|jpeg|webp|bmp)$/i.test(format))
    if (type) {
      const image = await read(type)
      if (image instanceof Blob && image.size) {
        if (image.size > defaults.clipboard.maxImageBytes) throw new AppFailure('CLIPBOARD_TOO_LARGE')
        const result = await sharp(Buffer.from(await image.arrayBuffer()), { limitInputPixels: 48_000_000 })
          .png().toBuffer({ resolveWithObject:true })
        if (result.data.length > defaults.clipboard.maxImageBytes) throw new AppFailure('CLIPBOARD_TOO_LARGE')
        const payload: Payload = {type:'image', text:null, html:null, rtf:null, url:null, blobHash:null, title:null}
        return {payload,image:{ bytes:result.data,width:result.info.width,height:result.info.height }}
      }
    }
    const bookmark = await read('electron application/bookmark')
    const textBlob = await read('text/plain')
    if (textBlob && textBlob.size > defaults.clipboard.maxTextBytes) throw new AppFailure('CLIPBOARD_TOO_LARGE')
    const text = (await textBlob?.text()) || bookmark?.url
    if (!text || fileUri.test(text)) return
    const html = await read('text/html')
    const rtf = await read('text/rtf')
    const url = asWebUrl(bookmark?.url || text)
    const payload: Payload = {
      type: url ? 'link' : 'text', text, url, blobHash: null, title: bookmark?.title?.slice(0, 160) || null,
      html: html && html.size <= 512_000 ? await html.text() : null,
      rtf: rtf && rtf.size <= 512_000 ? await rtf.text() : null,
    }
    return { payload }
  }

  async write(action: () => Promise<void>) {
    if (this.writing) throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
    this.records.interrupt()
    this.writing = true
    try {
      await action()
      return this.bridge?.sequence() ?? null
    } finally {
      const sequence = this.bridge?.sequence()
      if (sequence !== undefined && this.bridge?.ownsClipboard(sequence)) this.ownSequence = sequence
      this.writing = false
      this.schedule()
    }
  }

  async writePng(bytes: Uint8Array, guard?: () => void) {
    const png = new Blob([Uint8Array.from(bytes)], { type:'image/png' })
    guard?.()
    return this.write(() => clipboard.write([new ClipboardItem({'image/png':png})]))
  }

  async writeVerifiedText(text: string) {
    const before = this.bridge?.sequence()
    for (const backoff of [25, 50, 0]) {
      try {
        await this.write(() => clipboard.writeText(text))
        break
      } catch {
        if (!backoff || before === undefined || this.bridge?.sequence() !== before) {
          throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
        }
        await delay(backoff)
        if (this.bridge?.sequence() !== before) throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
      }
    }

    for (const backoff of [20, 40, 0]) {
      if (await clipboard.readText().catch(() => undefined) === text) return
      if (backoff) await delay(backoff)
    }
    throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
  }

  async writeSecret(text: string) {
    const blocked = new Blob([new Uint8Array(4)])
    const sequence = await this.write(() => clipboard.write([new ClipboardItem({
      'text/plain':text,
      'electron application/osclipboard;format="CanIncludeInClipboardHistory"':blocked,
      'electron application/osclipboard;format="CanUploadToCloudClipboard"':blocked,
    })])).catch(() => {throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)})
    if (await clipboard.readText().catch(() => undefined) !== text ||
        (sequence !== null && !this.bridge?.ownsClipboard(sequence))) {
      throw new AppFailure('CLIPBOARD_UNAVAILABLE',true)
    }
    return sequence
  }

  async writePayload(payload: Payload, plain: boolean, guard?: () => void) {
    if (payload.blobHash && !plain) {
      return this.writePng(await readFile(this.blobs.path(payload.blobHash)), guard)
    }
    const text = payload.text ?? payload.url
    if (text === null) throw new AppFailure('CLIPBOARD_UNSUPPORTED')
    guard?.()
    if (plain) return this.write(() => clipboard.writeText(text))
    const formats: Record<string,string | Electron.ClipboardBookmark> = {'text/plain':text}
    if (payload.html) formats['text/html'] = payload.html
    if (payload.rtf) formats['text/rtf'] = payload.rtf
    if (payload.url && payload.title) formats['electron application/bookmark'] = { url:payload.url, title:payload.title }
    return this.write(() => clipboard.write([new ClipboardItem(formats)]))
  }
}
