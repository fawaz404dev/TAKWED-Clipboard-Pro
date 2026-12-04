import { app, clipboard, dialog, globalShortcut, Menu, nativeImage, nativeTheme, Notification, powerMonitor, screen, shell, Tray } from 'electron'
import { mkdir, readdir, rm, statfs, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { release } from 'node:os'
import { z } from 'zod'
import type { Route, RouteInput, RouteOutput } from '../shared/api'
import { shortcutRecordingMs } from '../shared/api'
import { bounds, recordEditLimit, recordPageSize, type DesktopNotice, type Health, type Preferences, type View } from '../shared/model'
import en from '../../locales/desktop.en-US.json'
import ar from '../../locales/desktop.ar-EG.json'
import { Blobs } from './blobs'
import { Backups } from './backup'
import { Captures } from './capture'
import { ClipboardCapture, asWebUrl } from './clipboard'
import { openDatabase } from './database'
import { AppFailure } from './failure'
import { lifecycleDiagnostics } from './lifecycle-diagnostics'
import { installHandler } from './ipc'
import { Media } from './media'
import { loadNative } from './native'
import { QuickPaste } from './quick-paste'
import { Records } from './records'
import { readExportFolder, Settings } from './settings'
import { ExtraShortcuts, normalizeShortcut, ShortcutRegistry } from './shortcuts'
import { Uploads } from './uploads'
import { Vault } from './vault'
import { Windows } from './windows'
import { isStartupLaunch, WindowsStartup } from './windows-startup'
import type { BrowserWindow } from 'electron'

const appId = 'com.takwed.clipboardpro'
app.setAppUserModelId(appId)
app.enableSandbox()
let exiting = false
let showOnStartup = !isStartupLaunch(process.argv)
let restoreMain: (() => void) | undefined
const lifecycle = lifecycleDiagnostics()
const safeLinks = {
  website: 'https://takwed.net/',
  github: 'https://github.com/fawaz404dev/TAKWED-Clipboard-Pro',
  releases: 'https://github.com/fawaz404dev/TAKWED-Clipboard-Pro/releases',
  support: 'mailto:info@takwed.net',
  companyTeam: 'https://takwed.net/team',
  companyWhatsApp: 'https://wa.me/201111933193',
  providerTerms: 'https://basepic.com/terms',
  providerPrivacy: 'https://basepic.com/privacy',
}
const mainView = ['main'] as const
const popupView = ['popup'] as const
const recordsViews = ['main','popup'] as const
const allViews = ['main','popup','overlay','editor'] as const

async function start() {
  const root = app.getAppPath()
  const assets = join(root,'dist','resources')
  const profile = app.getPath('userData')
  const interfaceFonts = app.isPackaged ? join(profile,'fonts','thmanyah-sans') : join(root,'assets','fonts','thmanyah-sans')
  const db = openDatabase(join(profile,'data','profile.sqlite'),join(assets,'schema.sql'))
  db.pragma('secure_delete = ON')
  const blobs = new Blobs(db,join(profile,'data','blobs','sha256'))
  let settings = new Settings(db,app.getPreferredSystemLanguages())
  const placement = z.object({bounds,maximized:z.boolean()})
  const windows:Windows = new Windows(
    () => exiting,assets,() => lifecycle.log('main-window','hidden'),{
    load:() => {
      try {
        const row = db.prepare("SELECT value_json FROM app_settings WHERE key='main-window'").get() as {value_json:string} | undefined
        return row ? placement.parse(JSON.parse(row.value_json)) : undefined
      } catch { return undefined }
    },
    save:value => {
      try {
        db.prepare(`INSERT OR REPLACE INTO app_settings (key,value_json,updated_at) VALUES ('main-window',?,?)`)
          .run(JSON.stringify(value),new Date().toISOString())
      } catch { /* Keep the workspace available when geometry cannot be persisted. */ }
    },
  },(view,reason,recovering) => {
    lifecycle.log(view+'-renderer',reason,{severity:'error',subsystem:'renderer',retryable:recovering || view !== 'overlay'})
    if (recovering) lifecycle.log('main-window','recovery-scheduled')
    if (view === 'editor') windows.get('main')?.webContents.send('app:notice','EDITOR_SESSION_INTERRUPTED')
  })
  Menu.setApplicationMenu(null)
  const role = windows.role.bind(windows)
  const media = new Media()
  media.register(join(root,'dist','renderer'),blobs,interfaceFonts)
  const labels = () => (settings.get().locale === 'ar-EG' ? ar : en).desktop
  const changed = () => windows.broadcast('app:changed')
  const eventKeys = new Set([
    'errors.CLIPBOARD_UNAVAILABLE','errors.CLIPBOARD_TOO_LARGE','errors.PASTE_MANUAL',
    'desktop.eventBackup','desktop.eventRestore','desktop.eventCapture','desktop.reportReady',
  ])
  const recent = new Map<string,number>()
  function notify(key:string) {
    const now = Date.now()
    if (!eventKeys.has(key) || now - (recent.get(key) ?? 0) < 8_000) return
    recent.set(key,now)
    try {
      db.transaction(() => {
        db.prepare(`INSERT INTO activity_events (id,event_type,result_code,created_at)
          VALUES (?,'notification',?,?)`).run(randomUUID(),key,new Date(now).toISOString())
        db.prepare(`DELETE FROM activity_events WHERE event_type='notification' AND
          rowid NOT IN (SELECT rowid FROM activity_events WHERE event_type='notification' ORDER BY rowid DESC LIMIT 100)`).run()
      })()
      changed()
    } catch { /* Notification persistence does not block the underlying operation. */ }
  }
  const records = new Records(db)
  const vault = new Vault(db,changed)
  const uploads = new Uploads(db,blobs,() => settings.get().uploadEnabled,changed)
  const bridge = loadNative()
  const startup = new WindowsStartup(app,appId,process.execPath,bridge?.startupEntry,lifecycle.log)
  startup.reconcile(settings.get().startup)
  bridge?.registerInterfaceFonts?.(
    join(interfaceFonts,'thmanyah-sans-regular.otf'),join(interfaceFonts,'thmanyah-sans-bold.otf'),
  )
  const selectedFolder = () => readExportFolder(db)
  const testProfile = !app.isPackaged && process.argv.includes('--takwed-test-profile')
  const shortcutsSupported = !testProfile || process.argv.includes('--takwed-shortcut-fixture')
  const guardedClipboardFixture = testProfile && process.argv.includes('--takwed-clipboard-fixture')
  const captureClipboard = new ClipboardCapture(bridge,{ get: () => ({
    ...settings.get(), paused: exiting || settings.get().paused || !settings.get().onboarded || (testProfile && !guardedClipboardFixture),
  }) }, records,blobs,() => windows.broadcast('app:history-changed'),key => {
    notify('errors.' + key)
    windows.get('main')?.webContents.send('app:notice',key)
  })
  const captures = new Captures(media,windows,captureClipboard,() => settings.get(),
    () => selectedFolder() ?? join(app.getPath('pictures'),'TAKWED Clipboard Pro'),
    async (bytes,signal) => {
      const upload=await uploads.send(bytes,signal)
      let copied=false
      try {
        await copyUploadLink(upload.page)
        copied=true
      } catch { /* Upload is already committed. The editor offers a clipboard retry. */ }
      return {...upload,copied}
    },labels,bridge)
  async function copyUploadLink(text:string) {
    await captureClipboard.writeVerifiedText(text)
  }
  const staging = join(profile,'data','backup-staging')
  await mkdir(staging,{recursive:true})
  for (const item of await readdir(staging,{withFileTypes:true})) {
    if (item.isDirectory() && /^takwed-backup-[a-zA-Z0-9]{6}$/.test(item.name)) {
      await rm(join(staging,item.name),{recursive:true,force:true}).catch(() => undefined)
    }
  }
  const backups = new Backups(db,blobs,vault,changed,labels,staging)
  const listening = bridge?.start((event,sequence,foregroundUnchanged) => {
    if (exiting) return
    if (event === 'clipboard') captureClipboard.observe(sequence)
    else {
      if (event === 'quick-paste' && replacements.replaceWinV.registered) popup.show(null,foregroundUnchanged === true)
      if (event === 'capture' && replacements.replacePrintScreen.registered) startCapture()
    }
  }) ?? false

  const replacements = {
    replaceWinV:{set:bridge?.setWinV,registered:false,failure:'WIN_V_HOOK_UNAVAILABLE' as const},
    replacePrintScreen:{set:bridge?.setPrintScreen,registered:false,failure:'PRINT_SCREEN_HOOK_UNAVAILABLE' as const},
  }
  type Replacement = keyof typeof replacements
  const replacementKeys = ['replaceWinV','replacePrintScreen'] as const
  const shortcutPauses = new Set<'lock'|'sleep'|'recording'>()
  const replacementRetryDelays = [300,1000,2500]
  let replacementRetry:ReturnType<typeof setTimeout>|undefined
  function replacementPaused(key:Replacement) {
    return shortcutPauses.has('lock') || shortcutPauses.has('sleep') ||
      (key === 'replaceWinV' && shortcutPauses.has('recording'))
  }
  function syncReplacement(key:Replacement,requested=settings.get()[key]) {
    const replacement = replacements[key]
    const enabled = requested && !exiting && !replacementPaused(key)
    if (enabled === replacement.registered) return true
    if (!enabled) replacement.registered = false
    if (!listening || !shortcutsSupported || !replacement.set) return !enabled
    try {
      const applied = replacement.set(enabled)
      replacement.registered = enabled && applied
      return applied || !enabled
    } catch {
      return !enabled
    }
  }
  function syncReplacements(attempt=0) {
    clearTimeout(replacementRetry)
    const results = replacementKeys.map(key => syncReplacement(key))
    const delay = replacementRetryDelays[attempt]
    if (!exiting && attempt < replacementRetryDelays.length && results.some(result => !result)) {
      replacementRetry = setTimeout(() => {
        syncReplacements(attempt+1)
        windows.broadcast('app:settings')
      },delay)
    }
  }
  function pauseReplacements(reason:'lock'|'sleep'|'recording',paused:boolean) {
    if (paused) shortcutPauses.add(reason)
    else shortcutPauses.delete(reason)
    syncReplacements()
    if (paused && reason !== 'recording') bridge?.resetShortcutInput?.()
    windows.broadcast('app:settings')
  }
  function replacementStatus(key:Replacement):Health['winVStatus'] {
    if (!listening || !shortcutsSupported || !replacements[key].set) return 'unavailable'
    if (!settings.get()[key]) return 'windows'
    if (replacementPaused(key)) return 'paused'
    return replacements[key].registered ? 'registered' : 'unavailable'
  }
  const popup = new QuickPaste(windows,bridge,() => {
    if (!windows.get('popup')?.isVisible() && settings.get().systemNotifications && Notification.isSupported()) {
      new Notification({title:'TAKWED Clipboard Pro',body:labels().manualPaste,silent:true}).show()
    }
    notify('errors.PASTE_MANUAL')
  })
  const captureNotice = (code:'CAPTURE_CANCELLED'|'CAPTURE_UNAVAILABLE') => {
    const main = windows.get('main')
    if (main?.isVisible() && !main.isMinimized()) main.webContents.send('app:notice',code)
    else if (settings.get().systemNotifications && Notification.isSupported()) {
      const errors = (settings.get().locale === 'ar-EG' ? ar : en).errors
      new Notification({title:'TAKWED Clipboard Pro',body:errors[code],silent:true}).show()
    }
  }
  const captureLayoutChanged = () => {
    if (captures.cancelSelection()) captureNotice('CAPTURE_CANCELLED')
  }
  screen.on('display-metrics-changed',(_event,_display,metrics) => {
    windows.repositionPopup()
    if (metrics.some(metric => metric !== 'workArea')) captureLayoutChanged()
  })
  screen.on('display-added',captureLayoutChanged)
  screen.on('display-removed',() => {
    windows.repositionPopup()
    captureLayoutChanged()
  })
  const startCapture = () => {
    void captures.start().catch(() => {
      notify('desktop.eventCapture')
      captureNotice('CAPTURE_UNAVAILABLE')
    })
  }
  const toggleCapture = () => {
    settings.update({paused:!settings.get().paused})
    records.interrupt()
    trayMenu()
    changed()
  }
  let recording: {id:string; window:BrowserWindow; clear:() => void} | undefined
  const registry = new ShortcutRegistry(globalShortcut,shortcutsSupported,(target,accelerator) => {
    if (recording?.window.isFocused()) {
      recording.window.webContents.send('shortcuts:chord',{id:recording.id,accelerator})
      return
    }
    if (target === 'pasteShortcut') popup.show()
    else if (target === 'captureShortcut') startCapture()
    else if (target === 'openWindow') windows.show('main')
    else if (target === 'toggleCapture') toggleCapture()
    else if (target === 'lockVault') vault.lock()
    else if (target.startsWith('category:')) popup.show(target.slice('category:'.length))
  })
  const builtinKeys = ['pasteShortcut','captureShortcut'] as const
  const shortcuts = new ExtraShortcuts(db,registry,() => new Map(
    builtinKeys.map(key => [key,settings.get()[key]]),
  ))
  shortcuts.refresh()
  syncReplacements()
  lifecycle.log('clipboard-listener',listening ? 'active' : 'unavailable')
  lifecycle.log('quick-paste-shortcut',registry.isActive('pasteShortcut',settings.get().pasteShortcut) ? 'registered' : 'unavailable')
  lifecycle.log('capture-shortcut',registry.isActive('captureShortcut',settings.get().captureShortcut) ? 'registered' : 'unavailable')

  nativeTheme.themeSource = settings.get().theme
  const approvedIcon = nativeImage.createFromPath(join(assets,'app-icon.ico'))
  const trayImage = approvedIcon.isEmpty() ? nativeImage.createFromPath(join(assets,'tray-icon-32.png')) : approvedIcon
  if (trayImage.isEmpty()) {
    lifecycle.log('tray-icon','unavailable')
    throw new Error('Tray icon unavailable')
  }
  const tray = new Tray(trayImage)
  lifecycle.log('tray-icon',approvedIcon.isEmpty() ? 'png' : 'ico')
  lifecycle.log('tray','created')
  tray.setToolTip('TAKWED Clipboard Pro')
  let settingsRequested = false
  const openMain = () => {
    if (exiting) return
    windows.show('main')
    lifecycle.log('main-window','shown')
  }
  restoreMain = openMain
  tray.on('click',openMain)
  let confirmingExit = false
  async function exitFromTray() {
    if (exiting || confirmingExit) return
    confirmingExit = true
    try {
      if (windows.get('editor') || backups.inProgress) {
        const confirm = await dialog.showMessageBox({type:'warning',message:labels().trayExitActiveWork,
          buttons:[labels().cancel,labels().trayExit],defaultId:0,cancelId:0})
        if (confirm.response !== 1) return
      }
      lifecycle.log('tray-exit','requested')
      await backups.cancel()
      app.quit()
    } finally { confirmingExit = false }
  }
  function trayMenu() {
    if (exiting || tray.isDestroyed()) return
    const text = labels()
    const startupSnapshot = startup.read()
    const menu = Menu.buildFromTemplate([
      { id:'open',label:text.openApp,icon:nativeImage.createFromPath(join(assets,'app-icon-32.png')).resize({width:16,height:16}),click:openMain },
      { id:'quick-paste',label:text.quickPaste,click:() => popup.show() },
      { id:'capture',label:text.capture,click:startCapture },
      { id:'settings',label:text.settings,click:() => {settingsRequested = true;openMain()} },
      { type:'separator' },
      { label:settings.get().paused ? text.resume : text.pause,click:toggleCapture },
      { label:text.lockVault,click:() => vault.lock() },
      { id:'startup',type:'checkbox',label:text.startupConsent,checked:startupSnapshot.status === 'enabled',
        enabled:startupSnapshot.status !== 'unavailable' && settings.get().onboarded,
        click:item => {
          try { updateSettings({startup:item.checked}) }
          catch {
            trayMenu()
            tray.displayBalloon({title:'TAKWED Clipboard Pro',content:settings.get().locale === 'ar-EG' ? ar.errors.STARTUP_FAILED : en.errors.STARTUP_FAILED})
          }
        } },
      { type:'separator' },
      { id:'exit',label:text.trayExit,click:() => void exitFromTray() },
    ])
    menu.on('menu-will-show',() => {
      const current = startup.read()
      const item = menu.getMenuItemById('startup')
      if (item) {
        item.checked = current.status === 'enabled'
        item.enabled = current.status !== 'unavailable' && settings.get().onboarded
      }
      lifecycle.log('startup-read',current.status)
      windows.broadcast('app:settings')
    })
    tray.setContextMenu(menu)
  }
  trayMenu()

  const expire = () => {
    records.expire(settings.get().historyDays,settings.get().recycleDays)
    shortcuts.refresh()
  }
  const maintain = () => {
    try { expire(); changed() }
    catch { lifecycle.log('retention','failed',{severity:'warning',subsystem:'maintenance',retryable:true}) }
  }
  maintain()
  const maintenance = setInterval(maintain,60 * 60_000)

  function handle<K extends Route>(channel: K, allow: readonly View[],
    callback: (input: RouteInput<K>, window: BrowserWindow) => RouteOutput<K> | Promise<RouteOutput<K>>) {
    installHandler(channel,role,allow,callback,(route,failure) => {
      if (failure.code === 'PIN_INVALID' || failure.code === 'VAULT_LOCKED' || failure.code === 'PIN_EXPIRED') return
      lifecycle.log(route,failure.code,{severity:failure.code === 'INTERNAL_ERROR' ? 'error' : 'warning',subsystem:'ipc',
        correlationId:failure.correlationId,retryable:failure.retryable})
    })
  }
  const health = () => {
    const startupStatus = startup.read().status
    return {
    listening, startupSupported:startup.supported, startupStatus, trayAvailable:!tray.isDestroyed(), shortcutsSupported,
    winVStatus:replacementStatus('replaceWinV'),printScreenStatus:replacementStatus('replacePrintScreen'),
    startupRegistered:startupStatus === 'unavailable' ? undefined : startupStatus === 'enabled',
    pasteShortcutRegistered:registry.isActive('pasteShortcut',settings.get().pasteShortcut),
    captureShortcutRegistered:registry.isActive('captureShortcut',settings.get().captureShortcut),
    pasteShortcutIssue:registry.issue('pasteShortcut',settings.get().pasteShortcut),
    captureShortcutIssue:registry.issue('captureShortcut',settings.get().captureShortcut),
    lastClipboardEvent:captureClipboard.lastEvent(), databaseVersion:'001-baseline', version:app.getVersion(),
    runtime:`Windows ${release()} ${process.arch} · Electron ${process.versions.electron} · Node ${process.versions.node}`,
    }
  }

  handle('settings:get',allViews,() => settings.get())
  handle('settings:defaults',mainView,() => settings.baseline())
  handle('settings:retentionImpact',mainView,input => records.retentionImpact(input.historyDays,input.recycleDays))
  handle('settings:cleanExpired',mainView,() => { expire(); changed() })
  handle('settings:exportFolder',mainView,selectedFolder)
  handle('settings:chooseExportFolder',mainView,async (_input,window) => {
    const result = await dialog.showOpenDialog(window,{title:labels().chooseFolder,properties:['openDirectory','createDirectory']})
    if (result.canceled || !result.filePaths[0]) return false
    db.prepare(`INSERT OR REPLACE INTO app_settings (key,value_json,updated_at) VALUES ('quick-save-folder',?,?)`)
      .run(JSON.stringify(result.filePaths[0]),new Date().toISOString())
    changed()
    return true
  })
  handle('settings:resetExportFolder',mainView,() => {
    db.prepare("DELETE FROM app_settings WHERE key='quick-save-folder'").run()
    changed()
  })
  function updateSettings(patch:Partial<Preferences>) {
    const before = settings.get()
    const next = {...before,...patch}
    if (!next.onboarded && next.startup) throw new AppFailure('FORBIDDEN')
    if (!next.onboarded && replacementKeys.some(key => next[key])) throw new AppFailure('FORBIDDEN')
    if (patch.startup === true && !startup.supported) throw new AppFailure('STARTUP_FAILED')
    // Onboarding may grant startup consent once. Reset and editing never write its completion flag.
    if (before.onboarded && patch.onboarded === false) throw new AppFailure('FORBIDDEN')
    const bindings = new Map<string,string>()
    for (const key of builtinKeys) {
      if (patch[key] === undefined) continue
      patch[key] = normalizeShortcut(patch[key])
      bindings.set(key,patch[key])
    }
    const retentionChanged = next.historyDays !== before.historyDays || next.recycleDays !== before.recycleDays
    const startupRequested = patch.startup !== undefined && startup.supported
    const replacementChanges = replacementKeys.filter(key => next[key] !== before[key])
    const previousStartup = startupRequested ? startup.read() : undefined
    if (previousStartup?.status === 'unavailable') throw new AppFailure('STARTUP_FAILED')
    let saved: Preferences
    let startupAttempted = false
    try {
      const save = () => {
        return settings.update(patch,startupRequested || retentionChanged || replacementChanges.length ? value => {
          if (retentionChanged) records.expire(value.historyDays,value.recycleDays,true)
          for (const key of replacementChanges) {
            if (!syncReplacement(key,value[key])) throw new AppFailure(replacements[key].failure,true)
          }
          if (startupRequested) {
            startupAttempted = true
            startup.set(value.startup)
          }
        } : undefined)
      }
      saved = bindings.size ? registry.commit(bindings,shortcuts.configured(),save) : save()
    } catch (error) {
      for (const key of replacementChanges) syncReplacement(key,before[key])
      if (replacementChanges.length) syncReplacements()
      if (startupAttempted && previousStartup) {
        try { startup.restore(previousStartup) } catch { throw new AppFailure('STARTUP_FAILED') }
        finally { trayMenu();windows.broadcast('app:settings') }
      }
      throw error
    }
    nativeTheme.themeSource = saved.theme
    if (saved.paused !== before.paused || saved.onboarded !== before.onboarded) records.interrupt()
    if (retentionChanged) shortcuts.refresh()
    trayMenu()
    if (retentionChanged || saved.maskPreviews !== before.maskPreviews) changed()
    else windows.broadcast('app:settings')
    return saved
  }
  handle('settings:update',mainView,updateSettings)
  handle('app:health',recordsViews,health)
  handle('app:notifications',mainView,() => (
    db.prepare(`SELECT id,result_code AS key,created_at AS timestamp FROM activity_events
      WHERE event_type='notification' ORDER BY rowid DESC LIMIT 100`).all() as DesktopNotice[]
  ).filter(item => eventKeys.has(item.key)))
  handle('app:clearNotifications',mainView,() => {
    db.prepare("DELETE FROM activity_events WHERE event_type='notification'").run()
    changed()
  })
  handle('app:storage',mainView,async () => {
    const fs = await statfs(profile)
    const row = db.prepare(`SELECT (SELECT count(*) FROM clipboard_history) AS history,
      (SELECT count(*) FROM blobs WHERE ref_count>0) AS images,
      (SELECT COALESCE(sum(size_bytes),0) FROM blobs) AS bytes`).get() as {history:number;images:number;bytes:number}
    return {...row,free:fs.bavail*fs.bsize}
  })
  handle('app:cleanImages',mainView,() => {
    if (backups.inProgress) throw new AppFailure('DATABASE_LOCKED',true)
    const count=blobs.sweep()
    changed()
    return count
  })
  handle('app:diagnostics',mainView,async (_input,window) => {
    const data = { ...health(), integrity:db.pragma('quick_check',{simple:true}) === 'ok', lifecycle:lifecycle.read() }
    const result = await dialog.showSaveDialog(window,{
      defaultPath:'TAKWED-diagnostics.json',filters:[{ name:'JSON', extensions:['json'] }],
    })
    if (result.canceled || !result.filePath) return false
    await writeFile(result.filePath,JSON.stringify(data,null,2),'utf8')
    notify('desktop.reportReady')
    return true
  })
  handle('app:link',mainView,async key => shell.openExternal(safeLinks[key]))
  handle('app:takeSettingsRequest',mainView,() => {
    const requested = settingsRequested
    settingsRequested = false
    return requested
  })
  handle('app:show',recordsViews,view => {
    if (view === 'main') {
      popup.dismiss()
      windows.show('main')
    } else popup.show(null,false)
  })
  handle('app:popupTarget',popupView,() => ({...popup.state(),listening}))
  handle('popup:unlock',popupView,(input,window) => {
    const guard = () => popup.check(window,input.generation)
    guard()
    return vault.unlock(input.pin,guard)
  })
  handle('popup:credentials',popupView,() => vault.list().map(({id,title,username}) => ({
    id,title,hasUsername:Boolean(username?.trim()),
  })))
  handle('popup:interaction',popupView,input => popup.setInteraction(input.generation,input.active))
  handle('popup:credential',popupView,(input,window) => {
    popup.check(window,input.generation)
    const field=input.field ?? 'password'
    const authorize=field === 'password' ? vault.authorize() : undefined
    return popup.use(window,input.generation,input.mode === 'paste',guard => vault.copy(input.id,field,value => {
      guard()
      if (field === 'password') return captureClipboard.writeSecret(value)
      if (!value.trim()) throw new AppFailure('CLIPBOARD_UNSUPPORTED')
      return captureClipboard.write(() => clipboard.writeText(value))
    }),authorize)
  })
  handle('popup:delete',popupView,(input,window) => {
    popup.check(window,input.generation)
    if (input.scope === 'history') records.deleteHistory([input.id])
    else records.trash('library_item',[input.id],settings.get().recycleDays)
    changed()
  })
  handle('app:updateCheck',mainView,async () => {
    const response = await fetch('https://api.github.com/repos/fawaz404dev/TAKWED-Clipboard-Pro/releases/latest',{
      headers:{ Accept:'application/vnd.github+json','User-Agent':'TAKWED-Clipboard-Pro' },
      signal:AbortSignal.timeout(12_000),redirect:'error',
    }).catch(() => { throw new AppFailure('UPDATE_CHECK_FAILED',true) })
    if (response.status === 404) return {version:null,newer:false}
    if (!response.ok) throw new AppFailure('UPDATE_CHECK_FAILED',true)
    const info = z.object({tag_name:z.string().regex(/^v?\d+\.\d+\.\d+$/)}).safeParse(await response.json())
    if (!info.success) throw new AppFailure('UPDATE_CHECK_FAILED')
    const version = info.data.tag_name.replace(/^v/,'')
    const current = app.getVersion().split('.').map(Number)
    const candidate = version.split('.').map(Number)
    const firstDelta = candidate.map((part,index) => part - (current[index] ?? 0)).find(delta => delta !== 0) ?? 0
    return {version,newer:firstDelta > 0}
  })
  handle('window:maximized',['main','editor'],(_input,window) => window.isMaximized())
  handle('window:action',allViews,(action,window) => {
    const current = role(window)
    if (action === 'close') {
      if (current === 'editor') windows.closeEditor()
      else if (current === 'popup') popup.dismiss(true)
      else window.close()
    } else if (current === 'main' || current === 'editor') {
      if (action === 'minimize') window.minimize()
      else if (window.isMaximized()) window.unmaximize()
      else window.maximize()
    } else throw new AppFailure('FORBIDDEN')
  })
  handle('records:list',recordsViews,input => {
    const rows=records.list(input,settings.get().maskPreviews,recordPageSize+1)
    return {items:rows.slice(0,recordPageSize),hasMore:rows.length>recordPageSize}
  })
  handle('records:detail',recordsViews,input => {
    const {type,title,text} = records.get(input.scope,input.id)
    return {type,title,text:text?.slice(0,recordEditLimit) ?? null,truncated:(text?.length ?? 0)>recordEditLimit}
  })
  handle('records:openLink',recordsViews,async input => {
    const payload=records.get(input.scope,input.id)
    const url=payload.type==='link' ? asWebUrl(payload.url ?? payload.text ?? '') : null
    if (!url) throw new AppFailure('VALIDATION_FAILED')
    await shell.openExternal(url)
  })
  handle('records:action',recordsViews,async (input,window) => {
    const fromPopup = role(window) === 'popup'
    if (fromPopup) popup.check(window,input.generation)
    const payload = records.get(input.scope,input.id)
    if (input.edit !== undefined && payload.type !== 'image') {
      payload.text = input.edit
      payload.html = null
      payload.rtf = null
      payload.url = asWebUrl(input.edit)
    }
    const plain = input.mode === 'plain'
    if (fromPopup) {
      return popup.use(window,input.generation,input.mode !== 'copy',guard =>
        captureClipboard.writePayload(payload,plain,() => {
          guard()
          if (payload.blobHash) records.get(input.scope,input.id)
        }))
    }
    await captureClipboard.writePayload(payload,plain)
    return 'copied'
  })
  handle('records:removeHistory',mainView,input => { records.deleteHistory(input.ids); changed() })
  handle('records:save',recordsViews,(input,window) => {
    if (role(window) === 'popup') popup.check(window,input.generation)
    const payload = records.get('history',input.id)
    const id = records.insertItem({...payload,title:input.title ?? payload.title},input.category)
    changed()
    return id
  })
  handle('library:categories',recordsViews,() => records.categories())
  handle('library:createCategory',mainView,input => {
    const id=records.createCategory(input.name,input.parent,input)
    changed()
    return id
  })
  handle('library:updateCategory',mainView,input => { records.updateCategory(input.id,input.parent,input.name,input); changed() })
  handle('library:reorderCategory',mainView,input => { records.reorderCategory(input.id,input.direction); changed() })
  handle('library:duplicateCategory',mainView,input => {
    const id=records.duplicateCategory(input.id,input.parent)
    changed()
    return id
  })
  handle('library:create',mainView,input => {
    const url=input.type === 'link' ? asWebUrl(input.value) : null
    if (input.type === 'link' && !url) throw new AppFailure('VALIDATION_FAILED')
    const id=records.insertItem({type:input.type,title:input.title,text:input.value,url,html:null,rtf:null,blobHash:null},input.category)
    changed()
    return id
  })
  handle('library:edit',mainView,input => {
    const kind=records.get('library',input.id).type
    const url=kind === 'link' && input.value !== undefined ? asWebUrl(input.value) : undefined
    if (url === null) throw new AppFailure('VALIDATION_FAILED')
    records.updateItem(input.id,input.title,input.value,url)
    changed()
  })
  handle('library:move',recordsViews,(input,window) => {
    if (role(window) === 'popup') {
      popup.check(window,input.generation)
      if (input.ids.length !== 1) throw new AppFailure('FORBIDDEN')
    }
    records.moveItems(input.ids,input.category)
    changed()
  })
  handle('library:duplicate',recordsViews,(input,window) => {
    if (role(window) === 'popup') popup.check(window,input.generation)
    const id=records.duplicateItem(input.id,input.category)
    changed()
    return id
  })
  handle('library:flag',recordsViews,(input,window) => {
    if (role(window) === 'popup') popup.check(window,input.generation)
    records.setFlag(input.id,input.flag,input.value)
    changed()
  })
  handle('library:bulk',mainView,input => { records.applyBulk(input.ids,input.operation,input.category); changed() })
  handle('library:trash',mainView,input => { records.trash(input.type,input.ids,settings.get().recycleDays); shortcuts.refresh(); changed() })
  handle('trash:list',mainView,() => records.listTrash())
  handle('trash:restore',mainView,input => { records.restoreTrash(input.id); shortcuts.refresh(); changed() })
  handle('trash:purge',mainView,input => { records.purgeTrash(input.id); changed() })
  handle('trash:empty',mainView,() => { records.emptyTrash(); changed() })
  handle('vault:state',recordsViews,() => vault.state())
  handle('vault:setup',mainView,input => vault.setup(input.pin,input.confirmation))
  handle('vault:unlock',mainView,pin => vault.unlock(pin))
  handle('vault:changePin',mainView,input => vault.changePin(input.current,input.next,input.confirmation))
  handle('vault:lock',mainView,() => vault.lock())
  handle('vault:list',mainView,() => vault.list())
  handle('vault:create',mainView,input => vault.create(input.title,input.username,input.password))
  handle('vault:edit',mainView,input => vault.edit(input.id,input.title,input.username,input.password))
  handle('vault:reveal',mainView,(input,window) => vault.reveal(input.id,async (password,signal,durationMs) => {
    if (!window.isVisible() || window.isMinimized()) return
    const hide = () => vault.hideReveal()
    window.once('hide',hide)
    window.once('minimize',hide)
    window.once('closed',hide)
    const contents = window.webContents
    contents.once('render-process-gone',hide)
    try {
      const text = labels()
      const showNative = bridge?.showPasswordReveal
      const hideNative = bridge?.hidePasswordReveal
      const displayed = showNative && hideNative && !signal.aborted && await new Promise<boolean>(resolve => {
        const close = () => hideNative()
        const opened = showNative(window.getNativeWindowHandle(),{
          title:text.revealPassword,notice:text.revealNotice,label:text.password,hide:text.hidePassword,
          remaining:text.vaultTimeRemaining,secondsUnit:text.secondsValue.replace('{{value}}','').trim(),
          password,durationMs,rtl:settings.get().locale === 'ar-EG',
          dark:nativeTheme.shouldUseDarkColors,
        },() => {
          signal.removeEventListener('abort',close)
          resolve(true)
        })
        if (!opened) {
          resolve(false)
          return
        }
        signal.addEventListener('abort',close,{once:true})
        if (signal.aborted) close()
      })
      if (!displayed && !signal.aborted) {
        await dialog.showMessageBox(window,{
          type:'none',title:text.revealPassword,message:text.revealNotice,detail:password,
          buttons:[text.hidePassword],defaultId:0,cancelId:0,noLink:true,signal,
        })
      }
    } finally {
      window.off('hide',hide)
      window.off('minimize',hide)
      window.off('closed',hide)
      if (!contents.isDestroyed()) contents.off('render-process-gone',hide)
    }
  }))
  handle('vault:hideReveal',mainView,() => vault.hideReveal())
  handle('vault:copy',mainView,async input => {
    await vault.copy(input.id,input.field,async text => {
      if (input.field === 'password') await captureClipboard.writeSecret(text)
      else await captureClipboard.writeVerifiedText(text)
    })
  })
  handle('vault:delete',mainView,input => vault.delete(input.id))
  handle('vault:reset',mainView,() => vault.reset())
  handle('backup:create',mainView,async (input,window) => {
    const created = await backups.create(window,input.passphrase,input.confirmation)
    if (created) notify('desktop.eventBackup')
    return created
  })
  handle('backup:inspect',mainView,(input,window) => backups.inspect(window,input))
  handle('backup:cancel',mainView,(_input,window) => backups.cancel(window.id))
  handle('backup:restore',mainView,async (input,window) => {
    await backups.restore(window,input.id,input.pin,input.mode)
    records.interrupt()
    settings = new Settings(db,app.getPreferredSystemLanguages())
    syncReplacements()
    nativeTheme.themeSource = settings.get().theme
    if (startup.supported && input.mode === 'replace') {
      try { startup.set(false) } catch { window.webContents.send('app:notice','STARTUP_FAILED') }
    }
    shortcuts.refresh()
    trayMenu()
    notify('desktop.eventRestore')
    changed()
  })
  handle('capture:start',mainView,() => captures.start())
  handle('capture:session',['overlay','editor'],(_input,window) => captures.session(window))
  handle('capture:cancel',['overlay'],(_input,window) => { captures.cancelSelection(window) })
  handle('capture:preview',['overlay'],(input,window) => captures.preview(input,window))
  handle('capture:region',['overlay'],(input,window) => captures.confirm(input,window))
  handle('editor:export',['editor'],(input,window) => captures.export(input,window))
  handle('editor:cancelPrint',['editor'],id => captures.cancelPrint(id))
  handle('editor:newCapture',['editor'],(id,window) => captures.newCapture(id,window))
  handle('editor:uploadLink',['editor'],input => {
    if (!captures.ownsUpload(input.id)) throw new AppFailure('FORBIDDEN')
    return uploads.act(input.id,input.mode === 'copy' ? 'copyPage' : 'open',copyUploadLink,url => shell.openExternal(url))
  })
  handle('uploads:list',mainView,() => uploads.list())
  handle('uploads:action',mainView,input => uploads.act(input.id,input.mode,copyUploadLink,url => shell.openExternal(url)))
  handle('uploads:cancel',['editor'],() => captures.cancelUpload())
  handle('uploads:connectivity',mainView,() => uploads.checkConnectivity())
  handle('shortcuts:list',mainView,() => shortcuts.list())
  handle('shortcuts:repairReplacements',mainView,() => {
    const active = replacementKeys.filter(key => settings.get()[key] && !replacementPaused(key))
    if (!active.length) throw new AppFailure('HOTKEY_UNAVAILABLE')
    for (const key of active) syncReplacement(key,false)
    bridge?.resetShortcutInput?.()
    syncReplacements()
    windows.broadcast('app:settings')
    const failed = active.find(key => !replacements[key].registered)
    if (failed) throw new AppFailure(replacements[failed].failure,true)
  })
  handle('shortcuts:set',mainView,input => { shortcuts.set(input.target,input.accelerator); changed() })
  handle('shortcuts:remove',mainView,input => { shortcuts.remove(input.id); changed() })
  handle('shortcuts:recording',mainView,(input,window) => {
    if (!input.active) {
      if (recording?.id === input.id) recording.clear()
      return
    }
    if (!shortcutsSupported) throw new AppFailure('HOTKEY_UNAVAILABLE')
    if (!window.isFocused()) throw new AppFailure('FORBIDDEN')
    recording?.clear()
    const clear = () => {
      clearTimeout(timeout)
      window.removeListener('blur',clear)
      window.removeListener('closed',clear)
      if (recording?.id === input.id) {
        recording = undefined
        pauseReplacements('recording',false)
      }
    }
    const timeout = setTimeout(clear,shortcutRecordingMs)
    recording = {id:input.id,window,clear}
    pauseReplacements('recording',true)
    window.once('blur',clear)
    window.once('closed',clear)
  })

  powerMonitor.on('lock-screen',() => {pauseReplacements('lock',true);popup.dismiss();captures.cancelSelection();vault.lock()})
  powerMonitor.on('unlock-screen',() => pauseReplacements('lock',false))
  powerMonitor.on('suspend',() => {pauseReplacements('sleep',true);popup.dismiss();captures.cancelSelection();vault.lock()})
  powerMonitor.on('resume',() => pauseReplacements('sleep',false))
  const stopBackground = () => {
    if (exiting) return
    exiting = true
    lifecycle.log('shutdown','started')
    clearInterval(maintenance)
    clearTimeout(replacementRetry)
    recording?.clear()
    globalShortcut.unregisterAll()
    bridge?.stop()
    captures.shutdown()
    vault.lock()
    uploads.cancel()
    void backups.cancel()
    if (!tray.isDestroyed()) tray.destroy()
  }
  app.on('before-quit',stopBackground)
  app.on('browser-window-created',(_event,window) => {
    window.on('session-end',stopBackground)
  })
  app.on('browser-window-focus',(_event,window) => {
    if (windows.role(window) === 'main' && !exiting) windows.broadcast('app:settings')
  })
  app.on('quit',() => db.close())
  app.on('activate',openMain)
  app.on('window-all-closed',() => { /* Keep clipboard monitoring available from the system tray. */ })
  lifecycle.log('launch',isStartupLaunch(process.argv) ? 'startup-hidden' : 'manual')
  if (showOnStartup) openMain()
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance',(_event,argv) => {
    if (isStartupLaunch(argv)) {
      lifecycle.log('second-instance','startup-ignored')
      return
    }
    lifecycle.log('second-instance','manual')
    showOnStartup = true
    restoreMain?.()
  })
  void app.whenReady().then(start).catch(() => {
    lifecycle.log('launch','failed')
    if (showOnStartup) dialog.showErrorBox('TAKWED Clipboard Pro',en.desktop.startError)
    else process.stderr.write('TAKWED startup failed.\n')
    app.exit(1)
  })
}



