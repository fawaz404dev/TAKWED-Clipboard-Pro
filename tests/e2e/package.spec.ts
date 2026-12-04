import { expect, test, _electron } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { existsSync } from 'node:fs'
import { shortcutInput } from './shortcut-input'

test('installed executable launches with the native listener and SQLite',async () => {
  const executablePath=process.env.TAKWED_PACKAGED_EXE ?? ''
  test.skip(!executablePath,'Set TAKWED_PACKAGED_EXE to an installed or unpacked executable.')
  const profile=await mkdtemp(join(tmpdir(),'takwed-package-'))
  const input=await shortcutInput()
  const client=await _electron.launch({executablePath,args:['--user-data-dir='+profile]}).catch(async error => {
    await input.close()
    await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150})
    throw error
  })
  try {
    const page=await client.firstWindow()
    await expect(page.getByRole('dialog',{name:'Set up your workspace'})).toBeVisible({timeout:15_000})
    const result=await page.evaluate(() => window.takwed.health())
    expect(result.ok && result.data.listening).toBe(true)
    expect(result.ok && result.data.databaseVersion).toBe('001-baseline')
    expect(result.ok && result.data.startupSupported).toBe(existsSync(join(dirname(executablePath),'Uninstall TAKWED Clipboard Pro.exe')))
    expect(result.ok && result.data.trayAvailable).toBe(true)
    const registered = await client.evaluate(({globalShortcut}) => globalShortcut.isRegistered('Control+Shift+Space'))
    expect(result.ok && result.data.pasteShortcutRegistered).toBe(registered)
    if (!registered) expect(result.ok && result.data.pasteShortcutIssue).toBe('HOTKEY_CONFLICT')
    await page.getByRole('dialog').getByRole('checkbox').uncheck()
    await page.getByRole('button',{name:'Start using TAKWED'}).click()
    await page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Settings',exact:true}).click()
    await page.getByLabel('Theme',{exact:true}).selectOption('dark')
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark')

    const categories=page.getByRole('navigation',{name:'Settings categories'})
    await categories.getByRole('button',{name:'Global shortcuts',exact:true}).click()
    const winV=page.getByRole('switch',{name:'Win+V replacement'})
    await expect(winV).not.toBeChecked()
    await input.press('win-left')
    await expect.poll(() => input.counts.forwarded).toBe(2)
    await winV.click()
    await expect(winV).toBeChecked()
    await expect(page.getByRole('status').filter({hasText:'Registered for TAKWED'})).toBeVisible()
    const popupReady=client.waitForEvent('window')
    await input.press('win-left')
    const popup=await popupReady
    await expect(popup.getByRole('searchbox')).toBeVisible()
    await popup.getByRole('button',{name:'Close',exact:true}).click()
    await winV.click()
    await expect(winV).not.toBeChecked()
    await expect(page.getByRole('status').filter({hasText:'Windows Clipboard History'})).toBeVisible()
    const printScreen=page.getByRole('switch',{name:'Print Screen replacement'})
    await expect(printScreen).not.toBeChecked()
    await printScreen.click()
    await expect(printScreen).toBeChecked()
    await expect(page.getByRole('status').filter({hasText:'Registered for TAKWED'})).toBeVisible()
    await page.getByRole('button',{name:'Re-register Windows shortcuts'}).click()
    await expect(page.getByRole('status').filter({hasText:'Enabled Windows shortcut replacements were registered again.'})).toBeVisible()
    const captureReady=client.waitForEvent('window')
    await input.press('tap')
    const capture=await captureReady
    await expect(capture.locator('.capture-background')).toBeVisible()
    await capture.keyboard.press('Escape').catch(error => {if (!capture.isClosed()) throw error})
    await expect.poll(() => client.windows().filter(window => window.url().endsWith('view=overlay')).length).toBe(0)
    expect(input.counts.forwarded).toBe(2)
    await printScreen.click()
    await expect(printScreen).not.toBeChecked()
    await expect(page.getByRole('status').filter({hasText:'Windows handles Print Screen'})).toBeVisible()
    await input.press('win-right')
    await input.press('tap')
    await expect.poll(() => input.counts.forwarded).toBe(6)

    await page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'About the app',exact:true}).click()
    await expect(page.getByRole('heading',{name:'TAKWED Clipboard Pro',level:1})).toBeVisible()
    const team=page.getByRole('img',{name:'Group photo of the TAKWED team',exact:true})
    await team.scrollIntoViewIfNeeded()
    expect(await team.evaluate(async (image:HTMLImageElement) => {
      await image.decode()
      return image.naturalWidth
    })).toBe(1672)

    await page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Library',exact:true}).click()
    const category=page.getByRole('combobox',{name:'Category',exact:true})
    await category.click()
    await expect(page.getByRole('listbox',{name:'Category',exact:true})).toBeVisible()
    await category.press('Escape')
    await expect(category).toBeFocused()

    await page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Password Vault',exact:true}).click()
    await expect(page.getByRole('heading',{name:'PIN setup required',exact:true})).toBeVisible()
    await page.getByRole('button',{name:'Set up PIN',exact:true}).click()
    await expect(page.getByRole('dialog').getByLabel('PIN',{exact:true})).toBeFocused()
    await page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click()

    const displayCount = await client.evaluate(({screen}) => screen.getAllDisplays().length)
    expect(await page.evaluate(() => window.takwed.startCapture())).toMatchObject({ok:true})
    const overlays = client.windows().filter(window => window.url().endsWith('view=overlay'))
    expect(overlays).toHaveLength(displayCount)
    const openEditor = client.waitForEvent('window')
    await expect(overlays[0]!.locator('.capture-background')).toBeVisible()
    await overlays[0]!.mouse.click(100,120)
    const editor = await openEditor
    await expect(editor.getByRole('button',{name:'Save As',exact:true})).toBeEnabled()
    expect(client.windows().filter(window => window.url().endsWith('view=overlay'))).toHaveLength(0)
  } finally {
    await client.close()
    await input.close()
    await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150})
  }
})
