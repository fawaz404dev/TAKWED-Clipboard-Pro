import { dirname, extname, join, resolve, sep } from 'node:path'
import { open, readFile } from 'node:fs/promises'
import { BrowserWindow, net, protocol, session } from 'electron'
import { AppFailure } from './failure'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import type { Blobs } from './blobs'

const mime: Record<string,string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
}

export const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

protocol.registerSchemesAsPrivileged([{
  scheme: 'takwed',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false, codeCache: true },
}])

export class Media {
  images = new Map<string, Buffer>()
  private thumbnails = new Map<string, Promise<Buffer>>()

  private thumbnail(hash:string, path:string) {
    const existing = this.thumbnails.get(hash)
    if (existing) return existing
    const resized = sharp(path,{limitInputPixels:48_000_000})
      .resize(160,160,{fit:'inside',withoutEnlargement:true}).png().toBuffer()
    if (this.thumbnails.size >= 48) this.thumbnails.delete(this.thumbnails.keys().next().value!)
    this.thumbnails.set(hash,resized)
    void resized.catch(() => {if (this.thumbnails.get(hash) === resized) this.thumbnails.delete(hash)})
    return resized
  }

  register(renderer: string, blobs: Blobs, interfaceFonts:string) {
    session.defaultSession.setPermissionCheckHandler(() => false)
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
    session.defaultSession.on('will-download', event => event.preventDefault())
    protocol.handle('takwed', async request => {
      const goodHeaders = {
        'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
      }
      try {
        const url = new URL(request.url)
        const headers = { ...goodHeaders, 'Content-Type': 'image/png' }
        if (request.method !== 'GET' || url.host !== 'app' || url.username || url.password) return new Response(null, { status: 403 })
        const font = /^\/interface-fonts\/(thmanyah-sans-(?:light|regular|medium|bold|black)\.otf)$/.exec(url.pathname)?.[1]
        if (font) {
          const file = await open(join(interfaceFonts,font),'r')
          try {
            const info = await file.stat()
            if (!info.isFile() || info.size > 2_000_000) return new Response(null,{status:404,headers:goodHeaders})
            const bytes = Buffer.alloc(info.size)
            const { bytesRead } = await file.read(bytes,0,bytes.length,0)
            if (bytesRead !== bytes.length || bytes.toString('ascii',0,4) !== 'OTTO') {
              return new Response(null,{status:404,headers:goodHeaders})
            }
            return new Response(new Uint8Array(bytes),{headers:{...goodHeaders,'Content-Type':'font/otf'}})
          } finally {
            await file.close()
          }
        }
        const memory = /^\/session\/([0-9a-f-]{36})\.png$/.exec(url.pathname)?.[1]
        if (memory) {
          const bytes = this.images.get(memory)
          return bytes ? new Response(new Uint8Array(bytes), { headers }) : new Response(null, { status: 404 })
        }
        const hash = /^\/media\/([0-9a-f]{64})$/.exec(url.pathname)?.[1]
        if (hash && blobs.referenced(hash)) {
          if (url.search === '?thumb=1') {
            const thumbnail = await this.thumbnail(hash,blobs.path(hash))
            return blobs.referenced(hash)
              ? new Response(new Uint8Array(thumbnail),{headers})
              : new Response(null,{status:404,headers})
          }
          const upstream = await net.fetch(pathToFileURL(blobs.path(hash)).href)
          return new Response(upstream.body, { status: upstream.status, headers })
        }
        const print = /^\/print\/([0-9a-f-]{36})$/.exec(url.pathname)?.[1]
        if (print && this.images.has(print)) {
          const markup = '<!doctype html><meta charset="utf-8"><style>@page{margin:10mm}body{margin:0}img{display:block;max-width:100%;max-height:90vh;object-fit:contain;margin:auto}</style>' +
            '<img src="/session/' + print + '.png">'
          return new Response(markup, { headers: { ...goodHeaders, 'Content-Type': mime['.html']! } })
        }
        if (!/^\/(?:index\.html|assets\/[a-zA-Z0-9_.-]+)$/.test(url.pathname)) return new Response(null, { status: 404 })
        const file = resolve(renderer, '.' + url.pathname)
        if (!file.startsWith(resolve(renderer) + sep) || (dirname(file) !== renderer && dirname(file) !== join(renderer, 'assets'))) {
          return new Response(null, { status: 403 })
        }
        const type = mime[extname(file)]
        if (!type) return new Response(null, { status: 404 })
        return new Response(new Uint8Array(await readFile(file)), { headers: { ...goodHeaders, 'Content-Type': type } })
      } catch {
        return new Response(null, { status: 404, headers: goodHeaders })
      }
    })
  }

  async print(id:string,parent:BrowserWindow,signal:AbortSignal) {
    const window = new BrowserWindow({ parent, show: false, webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true } })
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', event => event.preventDefault())
    try {
      await window.loadURL('takwed://app/print/' + id)
      if (signal.aborted) return false
      return await new Promise<boolean>((resolve,reject) => {
        const cancel=()=>resolve(false)
        signal.addEventListener('abort',cancel,{once:true})
        const complete=(success:boolean,reason:string)=>{
          signal.removeEventListener('abort',cancel)
          if (success || /cancel/i.test(reason)) resolve(success)
          else reject(new AppFailure('PRINT_FAILED',true))
        }
        try {
          window.webContents.print({ silent: false, printBackground: true },complete)
        } catch {
          complete(false,'')
        }
      })
    } finally {
      if (!window.isDestroyed()) window.destroy()
    }
  }
}
