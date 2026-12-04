import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import en from '../../locales/desktop.en-US.json' with {type:'json'}
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}
import { shortcutInput } from './shortcut-input'

test('Print Screen reaches TAKWED or the next Windows hook according to its saved setting',async () => {
  const profile = await mkdtemp(join(tmpdir(),'takwed-print-screen-'))
  const fixture = join(profile,'fixture.cjs')
  // Exercise real Windows input routing with synthetic display pixels.
  await writeFile(fixture,`
    const { app, screen } = require('electron')
    const { join } = require('node:path')
    app.setAppPath(process.cwd())
    const bridge = require(join(process.cwd(),'native','build','Release','takwed_native.node'))
    const start = bridge.start
    const setPrintScreen = bridge.setPrintScreen
    globalThis.printScreenEvents = 0
    bridge.start = callback => start((event,sequence) => {
      if (event === 'capture') globalThis.printScreenEvents++
      callback(event,sequence)
    })
    bridge.setPrintScreen = enabled => enabled && globalThis.failPrintScreen ? false : setPrintScreen(enabled)
    bridge.captureDisplay = async (x,y,width,height) => ({x,y,width,height,pixels:Buffer.alloc(width*height*3,96)})
    app.whenReady().then(() => {
      const primary = screen.getPrimaryDisplay()
      screen.getAllDisplays = () => [primary]
    })
    require(join(process.cwd(),'dist','main','index.cjs'))
  `)
  const {press,counts,close} = await shortcutInput()
  const launch = () => _electron.launch({args:[fixture,'--takwed-test-profile','--takwed-shortcut-fixture','--user-data-dir='+profile]})
  let client:ElectronApplication | undefined
  try {
    client = await launch()
    let main = await client.firstWindow()
    const ui = en.desktop
    const onboarding = main.getByRole('dialog',{name:ui.onboardingTitle})
    await onboarding.getByLabel(ui.language).selectOption('en-US')
    await onboarding.getByRole('button',{name:ui.startHere}).click()
    const openShortcuts = async (text = ui) => {
      await main.getByRole('navigation',{name:text.navigation}).getByRole('button',{name:text.settings,exact:true}).click()
      await main.getByRole('navigation',{name:text.settingsCategories}).getByRole('button',{name:text.shortcuts,exact:true}).click()
    }
    const toggle = (text = ui) => main.getByRole('switch',{name:text.printScreenReplacement})
    const overlay = () => client!.windows().find(window => window.url().endsWith('view=overlay'))
    const events = () => client!.evaluate(() => (globalThis as typeof globalThis & {printScreenEvents:number}).printScreenEvents)
    const cancelOverlay = async () => {
      const page = overlay()!
      await page.keyboard.down('Escape').catch(error => {if (!page.isClosed()) throw error})
      await expect.poll(() => Boolean(overlay())).toBe(false)
    }
    await openShortcuts()
    await expect(toggle()).not.toBeChecked()
    await press('tap')
    await expect.poll(() => counts.forwarded).toBe(2)
    expect(await events()).toBe(0)

    await client.evaluate(() => {(globalThis as typeof globalThis & {failPrintScreen:boolean}).failPrintScreen = true})
    expect(await main.evaluate(() => window.takwed.updateSettings({replaceWinV:true,replacePrintScreen:true})))
      .toMatchObject({ok:false,error:{code:'PRINT_SCREEN_HOOK_UNAVAILABLE'}})
    await expect(toggle()).not.toBeChecked()
    await expect(main.getByRole('switch',{name:ui.winV})).not.toBeChecked()
    expect(await main.evaluate(() => window.takwed.health()))
      .toMatchObject({ok:true,data:{printScreenStatus:'windows',winVStatus:'windows'}})
    await client.evaluate(() => {(globalThis as typeof globalThis & {failPrintScreen:boolean}).failPrintScreen = false})

    await main.getByRole('switch',{name:ui.winV}).click()
    await expect(main.getByRole('switch',{name:ui.winV})).toBeChecked()
    await toggle().click()
    await expect(toggle()).toBeChecked()
    await press('modified')
    await expect.poll(() => counts.forwarded).toBe(4)
    expect(await events()).toBe(0)
    await press('repeat')
    await expect.poll(events).toBe(1)
    await expect.poll(() => Boolean(overlay())).toBe(true)
    await expect(overlay()!.locator('.capture-background')).toBeVisible()
    expect(counts.forwarded).toBe(4)
    await cancelOverlay()
    await main.getByRole('switch',{name:ui.winV}).click()
    await expect(main.getByRole('switch',{name:ui.winV})).not.toBeChecked()

    await client.evaluate(({powerMonitor}) => { powerMonitor.emit('lock-screen') })
    await press('tap')
    await expect.poll(() => counts.forwarded).toBe(6)
    expect(await events()).toBe(1)
    await client.evaluate(({powerMonitor}) => { powerMonitor.emit('unlock-screen') })
    await press('release')
    await expect.poll(events).toBe(2)
    await expect.poll(() => Boolean(overlay())).toBe(true)
    expect(counts.forwarded).toBe(6)

    await client.close()
    await press('tap')
    await expect.poll(() => counts.forwarded).toBe(8)
    client = await launch()
    main = await client.firstWindow()
    await openShortcuts()
    await expect(toggle()).toBeChecked()
    await client.evaluate(({BrowserWindow}) => {
      BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('view=main'))?.hide()
    })
    await press('tap')
    await expect.poll(events).toBe(1)
    await expect.poll(() => Boolean(overlay())).toBe(true)
    await expect(overlay()!.locator('.capture-background')).toBeVisible()
    await cancelOverlay()
    await client.evaluate(({BrowserWindow}) => {
      BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('view=main'))?.show()
    })

    await main.getByRole('navigation',{name:ui.settingsCategories}).getByRole('button',{name:ui.appearance,exact:true}).click()
    await main.getByLabel(ui.language,{exact:true}).selectOption('ar-EG')
    await expect(main.locator('html')).toHaveAttribute('dir','rtl')
    const rtl = ar.desktop as typeof ui
    await openShortcuts(rtl)
    await toggle(rtl).click()
    await expect(toggle(rtl)).not.toBeChecked()
    await press('tap')
    await expect.poll(() => counts.forwarded).toBe(10)
    expect(await events()).toBe(1)
    expect(await main.evaluate(() => window.takwed.health())).toMatchObject({ok:true,data:{printScreenStatus:'windows'}})
  } finally {
    await client?.close()
    await close()
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200})
  }
})
