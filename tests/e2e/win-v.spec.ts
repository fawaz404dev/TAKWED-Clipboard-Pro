import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import en from '../../locales/desktop.en-US.json' with { type:'json' }
import ar from '../../locales/desktop.ar-EG.json' with { type:'json' }

const ui = en.desktop
const state = (page:Page) => page.evaluate(async () => {
  const [settings,health] = await Promise.all([window.takwed.getSettings(),window.takwed.health()])
  if (!settings.ok || !health.ok) throw new Error('Could not read Win+V state')
  return [settings.data.replaceWinV,health.data.winVStatus,health.data.pasteShortcutRegistered]
})

test('Win+V installs the native hook on demand, dispatches Quick Paste and restores Windows behavior',async () => {
  const profile = await mkdtemp(join(tmpdir(),'takwed-winv-'))
  const fixture = join(profile,'fixture.cjs')
  // Keep real native registration and exercise its callback without sending a machine-wide keyboard chord.
  await writeFile(fixture,`
    const { app } = require('electron')
    const { join } = require('node:path')
    app.setAppPath(process.cwd())
    const bridge = require(join(process.cwd(), 'native', 'build', 'Release', 'takwed_native.node'))
    const start = bridge.start
    const setWinV = bridge.setWinV
    const rememberForeground = bridge.rememberForeground
    globalThis.winVTargetChecks = 0
    bridge.rememberForeground = () => {
      globalThis.winVTargetChecks++
      return rememberForeground()
    }
    bridge.start = callback => {
      globalThis.dispatchWinV = () => callback('quick-paste', 0, false)
      return start(callback)
    }
    bridge.setWinV = enabled => {
      globalThis.winVTransitions.push(enabled)
      return enabled && globalThis.failWinV ? false : setWinV(enabled)
    }
    globalThis.winVTransitions = []
    require(join(process.cwd(), 'dist', 'main', 'index.cjs'))
    let lock
    globalThis.setWinVDbLock = enabled => {
      if (enabled) {
        const Database = require(join(process.cwd(), 'node_modules', 'better-sqlite3'))
        lock = new Database(join(app.getPath('userData'), 'data', 'profile.sqlite'))
        lock.exec('BEGIN IMMEDIATE')
      } else {
        lock.exec('ROLLBACK')
        lock.close()
      }
    }
  `)
  const launch = () => _electron.launch({args:[fixture,'--takwed-test-profile','--takwed-shortcut-fixture','--user-data-dir='+profile]})
  let client:ElectronApplication | undefined
  try {
    client = await launch()
    let main = await client.firstWindow()
    const onboarding = main.getByRole('dialog',{name:ui.onboardingTitle})
    await onboarding.getByLabel(ui.language).selectOption('en-US')
    await onboarding.getByRole('button',{name:ui.startHere}).click()
    async function openShortcuts(text = ui) {
      await main.getByRole('navigation',{name:text.navigation}).getByRole('button',{name:text.settings,exact:true}).click()
      await main.getByRole('navigation',{name:text.settingsCategories}).getByRole('button',{name:text.shortcuts,exact:true}).click()
    }
    const toggle = (text = ui) => main.getByRole('switch',{name:text.winV})
    const visiblePopup = () => client!.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().some(window =>
      window.webContents.getURL().endsWith('view=popup') && window.isVisible()))
    const dispatch = () => client!.evaluate(() => (globalThis as typeof globalThis & { dispatchWinV:()=>void }).dispatchWinV())
    const transitions = () => client!.evaluate(() => (globalThis as typeof globalThis & { winVTransitions:boolean[] }).winVTransitions)
    await openShortcuts()
    await expect(toggle()).not.toBeChecked()
    const [, , fallback] = await state(main)
    expect(await state(main)).toEqual([false,'windows',fallback])
    expect(await transitions()).toEqual([])
    await dispatch()
    expect(await visiblePopup()).toBe(false)

    const setDbLock = (enabled:boolean) => client!.evaluate((_electron,enabled) => {
      (globalThis as typeof globalThis & { setWinVDbLock:(enabled:boolean) => void }).setWinVDbLock(enabled)
    },enabled)
    await setDbLock(true)
    try {
      await toggle().click()
      await expect(main.getByText(en.errors.DATABASE_LOCKED,{exact:true})).toBeVisible({timeout:8_000})
      expect(await state(main)).toEqual([false,'windows',fallback])
      expect(await transitions()).toEqual([])
    } finally {
      await setDbLock(false)
    }

    const failRegistration = (fail:boolean) => client!.evaluate((_electron,fail) => {
      (globalThis as typeof globalThis & { failWinV:boolean }).failWinV = fail
    },fail)
    await failRegistration(true)
    await toggle().click()
    await expect(main.getByText(en.errors.WIN_V_HOOK_UNAVAILABLE,{exact:true})).toBeVisible()
    expect(await state(main)).toEqual([false,'windows',fallback])
    await failRegistration(false)
    await toggle().click()
    await expect(toggle()).toBeChecked()
    await expect(main.getByRole('status').filter({hasText:ui.winVRegistered})).toBeVisible()
    expect(await state(main)).toEqual([true,'registered',fallback])
    expect(await transitions()).toEqual([true,true])
    const windowOpened = client.waitForEvent('window')
    await dispatch()
    await windowOpened
    await expect.poll(visiblePopup).toBe(true)
    expect(await client.evaluate(() => (globalThis as typeof globalThis & {winVTargetChecks:number}).winVTargetChecks)).toBe(0)

    await client.evaluate(({powerMonitor}) => {
      powerMonitor.emit('lock-screen')
      powerMonitor.emit('suspend')
      powerMonitor.emit('resume')
    })
    expect(await state(main)).toEqual([true,'paused',fallback])
    expect(await transitions()).toEqual([true,true,false])
    await expect.poll(visiblePopup).toBe(false)
    await dispatch()
    expect(await visiblePopup()).toBe(false)
    await client.evaluate(({powerMonitor}) => { powerMonitor.emit('unlock-screen') })
    expect(await state(main)).toEqual([true,'registered',fallback])
    expect(await transitions()).toEqual([true,true,false,true])

    await client.close()
    client = await launch()
    main = await client.firstWindow()
    await openShortcuts()
    await expect(toggle()).toBeChecked()
    expect((await state(main)).slice(0,2)).toEqual([true,'registered'])
    expect(await transitions()).toEqual([true])
    const categories = main.getByRole('navigation',{name:ui.settingsCategories})
    await categories.getByRole('button',{name:ui.appearance,exact:true}).click()
    await main.getByLabel(ui.language,{exact:true}).selectOption('ar-EG')
    await expect(main.locator('html')).toHaveAttribute('dir','rtl')
    const rtl = ar.desktop as typeof ui
    await openShortcuts(rtl)
    await expect(toggle(rtl)).toBeChecked()
    await toggle(rtl).click()
    await expect(toggle(rtl)).not.toBeChecked()
    expect((await state(main)).slice(0,2)).toEqual([false,'windows'])
    expect(await transitions()).toEqual([true,false])
    await dispatch()
    expect(await visiblePopup()).toBe(false)
  } finally {
    await client?.close()
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200})
  }
})
