import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { shortcutInput } from './shortcut-input'
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}

type Entry = {path:string;args:string[]}
type TrayFixture = {tray?:Electron.Tray;menu?:Electron.Menu}
const run = promisify(execFile)

test('installed Windows lifecycle verifies actual startup registration, tray residency and single-instance launches',async () => {
  const exe = process.env.TAKWED_PACKAGED_EXE
  test.skip(!exe || process.env.TAKWED_LIFECYCLE_QA !== '1','Use the guarded installer runner on a clean test account.')
  test.setTimeout(120_000)
  const profile = await mkdtemp(join(tmpdir(),'takwed-lifecycle-'))
  const deleted = join(profile,'tray-destroyed')
  const input = await shortcutInput()
  let client:ElectronApplication|undefined
  try {
    const launch = (args:string[] = []) => _electron.launch({executablePath:exe,args:[...args,'--user-data-dir='+profile]})
    client = await launch()
    let main = await client.firstWindow()
    const onboarding = main.getByRole('dialog')
    await onboarding.getByRole('combobox').selectOption('en-US')
    await onboarding.getByRole('button',{name:'Start using TAKWED'}).click()
    const openWindowsSettings = async () => {
      await main.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Settings',exact:true}).click()
      await main.getByRole('navigation',{name:'Settings categories'}).getByRole('button',{name:'Windows behavior'}).click()
    }
    const registration = () => client!.evaluate(() => {
      const require = process.getBuiltinModule('node:module')!.createRequire(process.resourcesPath+'/fixture.cjs')
      return (require('./takwed_native.node') as {startupEntry:() => Entry|null}).startupEntry()
    })
    const mainVisible = () => client!.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().some(window =>
      window.webContents.getURL().endsWith('view=main') && window.isVisible() && !window.isMinimized()))
    const inspectTray = () => client!.evaluate(({Tray},path) => {
      const state = {} as TrayFixture
      ;(globalThis as typeof globalThis & {trayFixture:TrayFixture}).trayFixture = state
      const setContextMenu = Tray.prototype.setContextMenu
      Tray.prototype.setContextMenu = function (menu) {
        state.tray = this
        if (menu) state.menu = menu
        setContextMenu.call(this,menu)
      }
      const destroy = Tray.prototype.destroy
      Tray.prototype.destroy = function () {
        destroy.call(this)
        if (this === state.tray && this.isDestroyed()) process.getBuiltinModule('node:fs')!.writeFileSync(path,'')
      }
    },deleted)
    const refreshTray = () => client!.evaluate(() => {
      const {menu} = (globalThis as typeof globalThis & {trayFixture:TrayFixture}).trayFixture
      menu?.emit('menu-will-show')
    })
    const trayItems = () => client!.evaluate(() => {
      const {menu} = (globalThis as typeof globalThis & {trayFixture:TrayFixture}).trayFixture
      return menu?.items.map(({id,label,checked}) => ({id,label,checked}))
    })
    const item = (id:string) => client!.evaluate((_electron,id) => {
      const menu = (globalThis as typeof globalThis & {trayFixture:TrayFixture}).trayFixture.menu
      const entry = menu?.getMenuItemById(id) ?? menu?.items.find(option => option.label === id)
      if (!entry) throw new Error('Tray menu item missing: '+id)
      entry.click(entry,undefined,{} as Electron.KeyboardEvent)
    },id)
    const shellTray = async (action:'Click'|'MenuOpen') => {
      const trayOwner = await client!.evaluate(() => process.pid)
      await run('powershell.exe',['-NoProfile','-NonInteractive','-Sta','-File',join(process.cwd(),'scripts','test-tray-shell.ps1'),
        '-Action',action,'-OwnerPid',String(trayOwner)],
        {windowsHide:true,timeout:16_000})
    }
    const toggle = () => main.getByRole('switch',{name:'Start TAKWED with Windows'})
    const secondary = async (args:string[]) => {
      const child = spawn(exe!,[...args,'--user-data-dir='+profile],{stdio:'ignore'})
      const [code] = await once(child,'exit')
      expect(code).toBe(0)
    }
    await inspectTray()
    await openWindowsSettings()
    if (process.env.TAKWED_UPGRADE_FIXTURE === '1') {
      await expect(toggle()).toBeChecked()
      expect(await registration()).toEqual({path:exe,args:['--hidden']})
      await toggle().click()
    }
    await expect(toggle()).not.toBeChecked()
    expect(await registration()).toBeNull()
    await client.evaluate(({app}) => {
      const apply = app.setLoginItemSettings
      app.setLoginItemSettings = options => {
        if (options.openAtLogin) {
          app.setLoginItemSettings = apply
          throw new Error('Fixture denied startup registration')
        }
        apply.call(app,options)
      }
    })
    await toggle().click()
    await expect(main.getByRole('alert')).toContainText('Windows could not apply the startup preference.')
    await expect(toggle()).not.toBeChecked()
    expect(await registration()).toBeNull()
    await toggle().click()
    await expect(toggle()).toBeChecked()
    expect(await registration()).toEqual({path:exe,args:['--startup-hidden']})

    await client.evaluate(({app,BrowserWindow}) => {
      app.setLoginItemSettings({path:process.execPath,args:['--startup-hidden'],openAtLogin:true,enabled:false})
      app.emit('browser-window-focus',{},BrowserWindow.getAllWindows()[0])
    })
    await expect(toggle()).not.toBeChecked()
    await expect(main.getByRole('status').filter({hasText:'Windows Startup Apps has disabled this entry.'})).toBeVisible()
    await refreshTray()
    expect(await trayItems()).toContainEqual({id:'startup',label:'Start TAKWED with Windows',checked:false})
    expect(await main.evaluate(() => window.takwed.getSettings())).toMatchObject({ok:true,data:{startup:true}})
    await toggle().click()
    await expect(toggle()).toBeChecked()
    await toggle().click()
    await expect(toggle()).not.toBeChecked()
    expect(await registration()).toBeNull()
    await toggle().click()
    await expect(toggle()).toBeChecked()
    await refreshTray()
    expect(await trayItems()).toContainEqual({id:'startup',label:'Start TAKWED with Windows',checked:true})
    await item('startup')
    await expect.poll(registration).toBeNull()
    await item('startup')
    await expect.poll(registration).toEqual({path:exe,args:['--startup-hidden']})
    await input.press('win-left')
    await expect.poll(() => input.counts.forwarded).toBe(2)
    expect(await main.evaluate(() => window.takwed.updateSettings({replaceWinV:true,replacePrintScreen:true})))
      .toMatchObject({ok:true})

    await main.getByRole('button',{name:'Close',exact:true}).click()
    await expect.poll(mainVisible).toBe(false)
    await secondary(['--startup-hidden'])
    expect(await mainVisible()).toBe(false)
    await shellTray('Click')
    await expect.poll(mainVisible).toBe(true)
    const pid = await client.evaluate(() => process.pid)
    await main.bringToFront()
    await input.press('alt-f4 '+pid)
    if (input.counts['foreign-focus']) {
      test.info().annotations.push({type:'OS foreground',description:'Windows denied foreground. Exercised the native BrowserWindow close event.'})
      await client.evaluate(({BrowserWindow}) => {BrowserWindow.getAllWindows()[0]?.close()})
    }
    await expect.poll(mainVisible).toBe(false)
    await input.press('clipboard-burst '+pid)
    expect(input.counts['clipboard-burst']).toBe(1)
    const popupReady=client.waitForEvent('window')
    await item('quick-paste')
    const popup = await popupReady
    await expect(popup.getByRole('searchbox')).toBeVisible()
    await popup.getByRole('button',{name:'Close',exact:true}).click()
    await input.press('win-left')
    await expect(popup.getByRole('searchbox')).toBeVisible()
    await popup.getByRole('button',{name:'Close',exact:true}).click()
    const captureReady = client.waitForEvent('window')
    await input.press('tap')
    const overlay = await captureReady
    await expect(overlay.locator('.capture-background')).toBeVisible()
    await overlay.keyboard.press('Escape').catch(error => {if (!overlay.isClosed()) throw error})
    await expect.poll(() => client!.windows().filter(window => window.url().endsWith('view=overlay')).length).toBe(0)
    expect(input.counts.forwarded).toBe(2)
    await item('Pause capture')
    expect(await main.evaluate(() => window.takwed.getSettings())).toMatchObject({ok:true,data:{paused:true}})
    await item('Resume capture')
    expect(await main.evaluate(() => window.takwed.getSettings())).toMatchObject({ok:true,data:{paused:false}})
    expect(await main.evaluate(() => window.takwed.vaultSetup({pin:'549181',confirmation:'549181'}))).toMatchObject({ok:true})
    expect(await main.evaluate(() => window.takwed.vaultState())).toMatchObject({ok:true,data:{expiresAt:expect.any(Number)}})
    await item('Lock vault')
    expect(await main.evaluate(() => window.takwed.vaultState())).toMatchObject({ok:true,data:{expiresAt:null}})
    const trayCaptureReady = client.waitForEvent('window')
    await item('capture')
    const trayOverlay = await trayCaptureReady
    await expect(trayOverlay.locator('.capture-background')).toBeVisible()
    await trayOverlay.keyboard.press('Escape').catch(error => {if (!trayOverlay.isClosed()) throw error})
    await expect.poll(() => client!.windows().filter(window => window.url().endsWith('view=overlay')).length).toBe(0)

    expect(await mainVisible()).toBe(false)
    await shellTray('MenuOpen')
    await expect.poll(mainVisible).toBe(true)
    await main.getByRole('button',{name:'Close',exact:true}).click()
    await expect.poll(mainVisible).toBe(false)
    await secondary([])
    await expect.poll(mainVisible).toBe(true)
    expect(client.windows().filter(window => window.url().endsWith('view=main'))).toHaveLength(1)
    expect(await main.evaluate(() => window.takwed.health())).toMatchObject({ok:true,data:{trayAvailable:true,startupStatus:'enabled',listening:true}})
    expect(await main.evaluate(async () => {
      const result = await window.takwed.health()
      return result.ok && typeof result.data.lastClipboardEvent === 'number'
    })).toBe(true)
    await item('settings')
    const navigation = main.getByRole('navigation',{name:'Settings categories'})
    await expect(navigation).toBeVisible()
    await navigation.getByRole('button',{name:'Appearance'}).click()
    await main.getByLabel('Theme',{exact:true}).selectOption('light')
    await expect(main.locator('html')).toHaveAttribute('data-theme','light')
    await main.getByLabel('Theme',{exact:true}).selectOption('dark')
    await main.getByLabel('Language',{exact:true}).selectOption('ar-EG')
    await expect(main.locator('html')).toHaveAttribute('dir','rtl')
    await expect(main.locator('html')).toHaveAttribute('data-theme','dark')
    await expect.poll(trayItems).toContainEqual({id:'exit',label:ar.desktop.trayExit,checked:false})
    await main.getByLabel(ar.desktop.language,{exact:true}).selectOption('en-US')
    await client.evaluate(({app}) => app.setLoginItemSettings({path:process.execPath,args:['--hidden'],openAtLogin:true}))
    const saved = await registration()
    expect(saved).toEqual({path:exe,args:['--hidden']})
    const processExit = once(client.process(),'exit')
    await item('exit').catch(() => undefined)
    expect((await processExit)[0]).toBe(0)
    expect(existsSync(deleted)).toBe(true)
    client = undefined

    client = await launch(saved!.args)
    await expect.poll(() => client!.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length)).toBe(0)
    await secondary(['--hidden'])
    expect(await mainVisible()).toBe(false)
    await shellTray('Click')
    main = await client.firstWindow()
    await expect.poll(mainVisible).toBe(true)
    expect(await registration()).toEqual({path:exe,args:['--startup-hidden']})
    await openWindowsSettings()
    await expect(toggle()).toBeChecked()
  } finally {
    await client?.close()
    await input.close()
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200})
  }
})
