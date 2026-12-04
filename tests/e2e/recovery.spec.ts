import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('recovers a visible renderer once, preserves the profile, and keeps a hidden crash in the tray',async () => {
  const profile = await mkdtemp(join(tmpdir(),'takwed-recovery-'))
  let client:ElectronApplication | undefined
  try {
    const executablePath = process.env.TAKWED_RECOVERY_PACKAGED_EXE
    client = await _electron.launch({executablePath,args:[...(executablePath ? [] : ['.','--takwed-test-profile']),
      '--user-data-dir='+profile]})
    let main = await client.firstWindow()
    await expect(main.getByRole('dialog')).toBeVisible()
    expect(await main.evaluate(() => window.takwed.updateSettings({onboarded:true,paused:true,locale:'ar-EG',theme:'light'})))
      .toMatchObject({ok:true})
    await expect(main.locator('html')).toHaveAttribute('dir','rtl')
    const count = () => client!.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length)
    const crash = async () => {
      const native = await client!.browserWindow(main)
      await native.evaluate(window => { window.webContents.forcefullyCrashRenderer() })
    }
    const replacement = client.waitForEvent('window')
    await crash()
    await expect.poll(() => main.isClosed()).toBe(true)
    main = await replacement
    await expect(main.locator('html')).toHaveAttribute('dir','rtl')
    await expect(main.locator('html')).toHaveAttribute('data-theme','light')
    expect(await main.evaluate(() => window.takwed.getSettings())).toMatchObject({ok:true,data:{paused:true}})
    expect(await main.evaluate(() => window.takwed.health())).toMatchObject({ok:true,data:{trayAvailable:true}})
    const synthetic = 'SYNTHETIC_SENSITIVE_SENTINEL'
    const rejected = await main.evaluate(value => window.takwed.list({scope:'history',search:value,offset:-1}),synthetic)
    expect(rejected).toMatchObject({ok:false,error:{code:'VALIDATION_FAILED',correlationId:expect.any(String)}})
    const diagnostics = join(profile,'diagnostics.json')
    await client.evaluate(({dialog},filePath) => {dialog.showSaveDialog = async () => ({canceled:false,filePath})},diagnostics)
    expect(await main.evaluate(() => window.takwed.diagnostics())).toMatchObject({ok:true,data:true})
    const data = await readFile(diagnostics,'utf8')
    expect(data).not.toContain(synthetic)
    expect(JSON.parse(data)).toMatchObject({integrity:true,lifecycle:expect.arrayContaining([
      expect.objectContaining({event:'main-renderer',severity:'error',subsystem:'renderer'}),
      expect.objectContaining({state:'recovery-scheduled'}),
      expect.objectContaining({state:'VALIDATION_FAILED',correlationId:rejected.ok ? '' : rejected.error.correlationId}),
    ])})
    await crash()
    await expect.poll(count).toBe(0)
    const reopen = async () => {
      const next = client!.waitForEvent('window')
      await client!.evaluate(({app}) => {app.emit('activate')})
      return next
    }
    main = await reopen()
    await expect(main.locator('html')).toHaveAttribute('dir','rtl')
    expect(await main.evaluate(() => window.takwed.windowAction('close'))).toMatchObject({ok:true})
    await expect.poll(async () => (await client!.browserWindow(main)).evaluate(window => window.isVisible())).toBe(false)
    await crash()
    await expect.poll(count).toBe(0)
    main = await reopen()
    await expect(main.locator('html')).toHaveAttribute('dir','rtl')
  } finally {
    await client?.close()
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:150})
  }
})
