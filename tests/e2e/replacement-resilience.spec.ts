import { existsSync } from 'node:fs'
import { mkdtemp,rm,writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron,expect,test,type ElectronApplication } from '@playwright/test'
import { shortcutInput } from './shortcut-input'

test('Win+V and Print Screen survive clipboard pressure, stale presses and transient resume failures',async () => {
  const profile = await mkdtemp(join(tmpdir(),'takwed-shortcut-resilience-'))
  const entry = join(profile,'fixture.cjs')
  const stalled = join(profile,'stalled')
  await writeFile(entry,`
    const { app,screen } = require('electron')
    const { join } = require('node:path')
    app.setAppPath(process.cwd())
    const bridge = require(join(process.cwd(),'native','build','Release','takwed_native.node'))
    const start = bridge.start
    const setWinV = bridge.setWinV
    const setPrintScreen = bridge.setPrintScreen
    globalThis.events = []
    globalThis.failures = 0
    globalThis.pasteBlockedWhileHeld = bridge.pasteModifiersHeld
    globalThis.loseHook = () => {setWinV(false);setPrintScreen(false);bridge.resetShortcutInput()}
    globalThis.stall = (marker,reset) => {
      require('node:fs').writeFileSync(marker,'')
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,2000)
      if (reset) {
        bridge.setWinV(false); bridge.setPrintScreen(false)
        bridge.setWinV(true); bridge.setPrintScreen(true)
      }
    }
    bridge.start = callback => start((...args) => {
      globalThis.events.push(args[0])
      callback(...args)
    })
    bridge.setWinV = enabled => {
      if (enabled && globalThis.failures > 0) {globalThis.failures--;return false}
      return setWinV(enabled)
    }
    bridge.captureDisplay = async (x,y,width,height) => {
      if (globalThis.captureFailure) throw new Error('Fixture display unavailable')
      return {x,y,width,height,pixels:Buffer.alloc(width*height*3,96)}
    }
    app.whenReady().then(() => {
      const primary = screen.getPrimaryDisplay()
      screen.getAllDisplays = () => [primary]
    })
    require(join(process.cwd(),'dist','main','index.cjs'))
  `)
  const input = await shortcutInput()
  let client:ElectronApplication|undefined
  try {
    client = await _electron.launch({args:[entry,'--takwed-test-profile','--takwed-shortcut-fixture','--user-data-dir='+profile]})
    const main = await client.firstWindow()
    const onboarding = main.getByRole('dialog')
    await onboarding.getByRole('combobox').selectOption('en-US')
    await onboarding.getByRole('button',{name:'Start using TAKWED'}).click()
    const getEvents = () => client!.evaluate(() => (globalThis as typeof globalThis & {events:string[]}).events)
    const nativeCounts = async () => {
      const events = await getEvents()
      return ['quick-paste','capture'].map(kind => events.filter(event => kind === event).length)
    }
    const set = (winV:boolean,printScreen:boolean) => main.evaluate(([replaceWinV,replacePrintScreen]) =>
      window.takwed.updateSettings({replaceWinV,replacePrintScreen}),[winV,printScreen] as const)
    const health = () => main.evaluate(() => window.takwed.health())
    const visible = (view:string) => client!.evaluate(({BrowserWindow},view) => BrowserWindow.getAllWindows().some(window =>
      window.webContents.getURL().endsWith('view='+view) && window.isVisible()),view)
    const closeUi = async (view:string) => {
      const page = client!.windows().find(window => window.url().endsWith('view='+view))!
      if (view === 'popup') await page.getByRole('button',{name:'Close',exact:true}).click()
      else {
        await page.locator('.capture-background').waitFor()
        await page.keyboard.press('Escape').catch(error => {if (!page.isClosed()) throw error})
      }
      await expect.poll(() => visible(view)).toBe(false)
    }

    await input.press('win-left')
    await expect.poll(() => input.counts.forwarded).toBe(2)
    expect(await set(true,true)).toMatchObject({ok:true})
    await input.press('win-modified')
    await expect.poll(() => input.counts.forwarded).toBe(4)
    await input.press('win-v-first')
    await expect.poll(() => input.counts.forwarded).toBe(7)
    expect(await nativeCounts()).toEqual([0,0])
    await input.press('win-repeat')
    await expect.poll(nativeCounts).toEqual([1,0])
    await expect.poll(() => input.counts.masked).toBeGreaterThan(0)
    expect(input.counts.forwarded).toBe(7)
    await expect.poll(() => visible('popup')).toBe(true)
    await closeUi('popup')
    await input.press('win-right')
    await expect.poll(nativeCounts).toEqual([2,0])
    await expect.poll(() => visible('popup')).toBe(true)
    await closeUi('popup')

    // Keep the paired release suppressed even when the user turns off replacement mid-press.
    await input.press('win-down')
    await expect.poll(nativeCounts).toEqual([3,0])
    await input.press('win-release-modifier')
    const pasteBlocked = () => client!.evaluate(() =>
      (globalThis as typeof globalThis & {pasteBlockedWhileHeld:()=>boolean}).pasteBlockedWhileHeld())
    expect(await pasteBlocked()).toBe(true)
    await input.press('paste-input')
    await expect.poll(() => input.counts['paste-forwarded']).toBe(2)
    expect(await pasteBlocked()).toBe(true)
    expect(await set(false,true)).toMatchObject({ok:true})
    await input.press('win-up')
    await expect.poll(pasteBlocked).toBe(false)
    expect(input.counts.forwarded).toBe(7)
    await closeUi('popup')
    expect(await set(true,true)).toMatchObject({ok:true})

    const pid = await client.evaluate(() => process.pid)
    const pauseMain = (marker:string,reset:boolean) => client!.evaluate((_electron,{marker,reset}) => {
      (globalThis as typeof globalThis & {stall:(marker:string,reset:boolean)=>void}).stall(marker,reset)
    },{marker,reset})
    const pressure = pauseMain(stalled,false)
    await expect.poll(() => existsSync(stalled),{intervals:[20]}).toBe(true)
    await input.press('clipboard-burst '+pid)
    await input.press('win-left')
    await input.press('tap')
    await pressure
    expect(input.counts['clipboard-burst']).toBe(1)
    await expect.poll(nativeCounts).toEqual([4,1])
    expect(input.counts.forwarded).toBe(7)
    expect((await getEvents()).filter(kind => kind === 'clipboard').length).toBeGreaterThanOrEqual(64)
    await expect.poll(() => visible('overlay')).toBe(true)
    await closeUi('overlay')
    if (await visible('popup')) await closeUi('popup')

    const resetting = stalled+'-reset'
    const beforeReset = pauseMain(resetting,true)
    await expect.poll(() => existsSync(resetting),{intervals:[20]}).toBe(true)
    await input.press('win-left')
    await input.press('tap')
    await beforeReset
    await input.press('win-right')
    await expect.poll(nativeCounts).toEqual([5,1])
    expect(input.counts.forwarded).toBe(7)
    await expect.poll(() => visible('popup')).toBe(true)
    await closeUi('popup')

    await client.evaluate(({powerMonitor}) => {
      (globalThis as typeof globalThis & {failures:number}).failures = 1
      powerMonitor.emit('lock-screen')
      powerMonitor.emit('suspend')
      powerMonitor.emit('resume')
    })
    expect(await health()).toMatchObject({ok:true,data:{winVStatus:'paused',printScreenStatus:'paused'}})
    await client.evaluate(({powerMonitor}) => {powerMonitor.emit('unlock-screen')})
    expect(await health()).toMatchObject({ok:true,data:{winVStatus:'unavailable',printScreenStatus:'registered'}})
    await expect.poll(health).toMatchObject({ok:true,data:{winVStatus:'registered',printScreenStatus:'registered'}})
    await input.press('win-right')
    await expect.poll(nativeCounts).toEqual([6,1])
    await expect.poll(() => visible('popup')).toBe(true)
    await closeUi('popup')
    await main.bringToFront()
    await client.evaluate(() => {(globalThis as typeof globalThis & {captureFailure:boolean}).captureFailure = true})
    await input.press('tap')
    await expect(main.getByRole('alert')).toContainText('The selection could not be captured')
    expect(await visible('overlay')).toBe(false)
    await client.evaluate(() => {(globalThis as typeof globalThis & {captureFailure:boolean}).captureFailure = false})
    await input.press('tap')
    await expect.poll(nativeCounts).toEqual([6,3])
    await expect.poll(() => visible('overlay')).toBe(true)
    await closeUi('overlay')

    await client.evaluate(() => {(globalThis as typeof globalThis & {loseHook:()=>void}).loseHook()})
    await input.press('win-left')
    await input.press('tap')
    await expect.poll(() => input.counts.forwarded).toBe(11)
    expect(await nativeCounts()).toEqual([6,3])
    await main.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Settings',exact:true}).click()
    await main.getByRole('navigation',{name:'Settings categories'}).getByRole('button',{name:'Global shortcuts',exact:true}).click()
    await main.getByRole('button',{name:'Re-register Windows shortcuts',exact:true}).click()
    await expect(main.getByRole('status').filter({hasText:'Enabled Windows shortcut replacements were registered again.'})).toBeVisible()
    await input.press('win-left')
    await expect.poll(nativeCounts).toEqual([7,3])
    await expect.poll(() => visible('popup')).toBe(true)
    await closeUi('popup')
    await input.press('tap')
    await expect.poll(nativeCounts).toEqual([7,4])
    await expect.poll(() => visible('overlay')).toBe(true)
    expect(input.counts.forwarded).toBe(11)
    await closeUi('overlay')

    const fullQueue = stalled+'-full-queue'
    const waitForDrain = pauseMain(fullQueue,false)
    await expect.poll(() => existsSync(fullQueue),{intervals:[20]}).toBe(true)
    await input.press('snapshot-burst')
    await expect.poll(() => input.counts.forwarded).toBe(15)
    await waitForDrain
    await expect.poll(nativeCounts).toEqual([7,12])
    await expect.poll(() => visible('overlay')).toBe(true)
    expect(client.windows().filter(window => window.url().endsWith('view=overlay'))).toHaveLength(1)
  } finally {
    await input.close()
    await client?.close()
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200})
  }
})
