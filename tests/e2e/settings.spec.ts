import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import en from '../../locales/desktop.en-US.json' with {type:'json'}
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}

const runFile = promisify(execFile)
const ui = en.desktop
const categoryNames = ['appearance','behavior','clipboardPreferences','retention','shortcuts',
  'settingsCapture','exportSettings','sharingSettings','systemSettings'] as const
let app:ElectronApplication
let main:Page
let profile:string
let native:boolean
let errors:string[]

async function launch(scale?:number) {
  app = await _electron.launch({args:['.','--takwed-test-profile','--user-data-dir='+profile,
    ...(scale ? ['--force-device-scale-factor='+scale] : []),
    ...(native ? ['--takwed-shortcut-fixture'] : [])]})
  main = await app.firstWindow()
  main.on('pageerror',error => errors.push(error.message))
  main.on('console',message => {if (message.type() === 'error') errors.push(message.text())})
}

test.beforeEach(async () => {
  native = test.info().title.includes('native shortcut')
  errors = []
  profile = await mkdtemp(join(tmpdir(),'takwed-settings-'))
  await launch()
  const dialog = main.getByRole('dialog',{name:ui.onboardingTitle})
  await dialog.getByLabel(ui.language).selectOption('en-US')
  await expect(dialog.getByRole('checkbox')).toBeDisabled()
  await expect(dialog.getByRole('checkbox')).not.toBeChecked()
  await dialog.getByRole('button',{name:ui.startHere}).click()
  await expect(dialog).toBeHidden()
  await openSettings()
})
test.afterEach(async () => {
  await app?.close()
  await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200})
  expect(errors).toEqual([])
})

function openSettings() {
  return main.getByRole('navigation',{name:ui.navigation}).getByRole('button',{name:ui.settings,exact:true}).click()
}
function section(key:(typeof categoryNames)[number], text = ui) {
  return main.getByRole('navigation',{name:text.settingsCategories}).getByRole('button',{name:text[key],exact:true})
}
function field(key:keyof typeof ui) { return main.getByLabel(ui[key],{exact:true}) }
function button(key:keyof typeof ui) { return main.getByRole('button',{name:ui[key],exact:true}) }
function card(key:keyof typeof ui) { return main.locator('.settings-card').filter({has:main.getByRole('heading',{name:ui[key],exact:true,level:3})}) }
const preferences = () => main.evaluate(async () => {
  const result = await window.takwed.getSettings()
  if (!result.ok) throw new Error(result.error.code)
  return result.data
})

test('search, keyboard focus, switches, and layout across locales, themes, and sizes',async () => {
  const info = test.info()
  const search = field('searchSettings')
  await search.fill('text stroke')
  await search.press('Enter')
  await expect(field('editorTool')).toBeFocused()
  await expect(field('editorTool')).toHaveValue('textStroke')
  await search.fill('nonexistentzz')
  await expect(main.getByRole('heading',{name:ui.noSettingsResults})).toBeVisible()
  await search.press('Escape')
  await expect(search).toHaveValue('')
  await search.fill('shortcut')
  await search.press('ArrowDown')
  const resultList = main.getByRole('region',{name:ui.settingsSearchResults})
  const results = resultList.getByRole('button')
  await expect(results.first()).toBeFocused()
  await main.keyboard.press('ArrowDown')
  await expect(results.nth(1)).toBeFocused()
  await main.keyboard.press('ArrowUp')
  await expect(results.first()).toBeFocused()
  await main.keyboard.press('Escape')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
  await search.fill(ui.systemSettings)
  await search.press('Enter')
  await expect(main.getByRole('heading',{name:ui.systemSettings,exact:true,level:2})).toBeFocused()
  await section('appearance').focus()
  await main.keyboard.press('Enter')
  await main.getByText(ui.compact,{exact:true}).click()
  await expect(field('compact')).toBeChecked()
  await expect.poll(async () => (await preferences()).compact).toBe(true)
  await expect(main.locator('html')).toHaveAttribute('data-density','compact')
  await field('reduceMotion').focus()
  await main.keyboard.press('Space')
  await expect(main.locator('html')).toHaveAttribute('data-motion','reduced')
  await expect(main.locator('.settings-section:not([hidden])')).toHaveCSS('animation-name','none')
  await field('reduceMotion').focus()
  await main.keyboard.press('Shift+Tab')
  await expect(main.getByRole('button',{name:'Reset Compact layout',exact:true})).toBeFocused()
  await button('restoreDefaults').focus()
  await main.keyboard.press('Enter')
  const reset = main.getByRole('dialog',{name:ui.restoreDefaults})
  await expect(reset).toBeVisible()
  await main.keyboard.press('Escape')
  await expect(reset).toBeHidden()
  await expect(button('restoreDefaults')).toBeFocused()
  await field('theme').selectOption('system')
  await expect(main.locator('html')).toHaveAttribute('data-theme','system')

  const frames = [
    {lang:'en-US',theme:'light',width:1232,height:800},
    {lang:'en-US',theme:'dark',width:1500,height:900},
    {lang:'en-US',theme:'light',width:820,height:580},
    {lang:'ar-EG',theme:'dark',width:980,height:680},
    {lang:'ar-EG',theme:'light',width:820,height:580},
  ] as const
  for (const frame of frames) {
    const text = frame.lang === 'ar-EG' ? ar.desktop : ui
    const direction = frame.lang === 'ar-EG' ? 'rtl' : 'ltr'
    await app.evaluate(({BrowserWindow},size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width,size.height), frame)
    await main.getByLabel(ui.language,{exact:true}).or(main.getByLabel(ar.desktop.language,{exact:true})).selectOption(frame.lang)
    await main.getByLabel(text.theme,{exact:true}).selectOption(frame.theme)
    await expect(main.locator('html')).toHaveAttribute('dir',direction)
    await expect(main.locator('html')).toHaveAttribute('data-theme',frame.theme)
    await section('appearance',text).click()
    await main.locator('.page').evaluate(element => element.scrollTop = 0)
    const minimumEnglish = frame.lang === 'en-US' && frame.width === 820
    await main.screenshot({path:info.outputPath(`after-${direction}-${frame.theme}-appearance${minimumEnglish ? '-minimum' : ''}.png`),animations:'disabled'})
    if (minimumEnglish) {
      for (const item of [section('appearance',text),section('settingsCapture',text)]) {
        const lines = await item.locator('span').evaluate(element => {
          const range = document.createRange()
          range.selectNodeContents(element)
          return range.getClientRects().length
        })
        expect(lines).toBe(1)
      }
    }
    for (const key of categoryNames) {
      await section(key,text).click()
      await expect(section(key,text)).toHaveAttribute('aria-current','page')
      const layout = await main.locator('.settings-section:not([hidden])').evaluate(element => {
        const section = element.getBoundingClientRect()
        return {
          page:element.closest('.page')!.scrollWidth-element.closest('.page')!.clientWidth,
          overflow:[...element.querySelectorAll('button,input,select,textarea')].some(control => {
            const bounds = control.getBoundingClientRect()
            return bounds.width > 0 && (bounds.left < section.left-1 || bounds.right > section.right+1)
          }),
        }
      })
      expect(layout.page).toBeLessThanOrEqual(1)
      expect(layout.overflow).toBe(false)
      if (frame.lang === 'ar-EG' && frame.theme === 'light' && key === 'shortcuts') {
        await main.screenshot({path:info.outputPath('after-rtl-light-shortcuts.png'),animations:'disabled'})
      }
    }
    if (frame.lang === 'ar-EG') {
      const arabicSearch=main.getByRole('searchbox',{name:text.searchSettings,exact:true})
      await arabicSearch.fill(text.dragThreshold)
      await arabicSearch.press('Enter')
      await expect(main.getByRole('slider',{name:text.dragThreshold,exact:true})).toBeFocused()
    }
    await section('appearance',text).click()
  }
})

test('keeps Settings usable at four additional Electron scale factors',async () => {
  test.setTimeout(75_000)
  for (const scale of [1,1.5,1.75,2]) {
    await app.close()
    await launch(scale)
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0]?.setSize(820,580))
    await expect.poll(() => main.evaluate(() => window.devicePixelRatio)).toBe(scale)
    const language=scale === 1 || scale === 1.75 ? 'en-US' : 'ar-EG'
    const text=language === 'ar-EG' ? ar.desktop : ui
    await main.getByRole('navigation').getByRole('button',{name:/^(Settings|الإعدادات)$/}).click()
    await main.getByLabel(ui.language,{exact:true}).or(main.getByLabel(ar.desktop.language,{exact:true})).selectOption(language)
    await expect(main.locator('html')).toHaveAttribute('lang',language)
    for (const key of categoryNames) {
      await section(key,text).click()
      await expect(section(key,text)).toHaveAttribute('aria-current','page')
      const overflow=await main.locator('.page').evaluate(element => element.scrollWidth - element.clientWidth)
      expect(overflow).toBeLessThanOrEqual(1)
    }
    if (scale === 2) {
      await section('exportSettings',text).click()
      await main.screenshot({path:test.info().outputPath('after-rtl-200-export.png'),animations:'disabled'})
    }
  }
})

test('validates grouped values, preserves drafts after a real database lock, and restores scoped defaults',async () => {
  await section('behavior').click()
  await expect(field('startupConsent')).toBeDisabled()
  const unavailable = await main.evaluate(() => window.takwed.updateSettings({startup:true}))
  expect(!unavailable.ok && unavailable.error.code).toBe('STARTUP_FAILED')
  expect((await preferences()).startup).toBe(false)
  await expect(main.getByText(ui.closeBehaviorHelp,{exact:true})).toBeVisible()
  await section('clipboardPreferences').click()
  await main.getByText(ui.pause,{exact:true}).last().click()
  await expect(field('pause')).toBeChecked()
  await field('maskPreviews').uncheck()
  await expect(field('maskPreviews')).not.toBeChecked()
  const excluded = field('excludedExecutables')
  await excluded.fill('C:/Notepad.exe')
  await expect(excluded).toHaveAttribute('aria-invalid','true')
  await expect(card('excludedApps').getByRole('button',{name:ui.save,exact:true})).toBeDisabled()
  await excluded.fill('NOTEPAD.EXE\nnotepad.exe\ncalc.exe')
  await main.getByRole('navigation',{name:ui.navigation}).getByRole('button',{name:ui.overview,exact:true}).click()
  await openSettings()
  await expect(excluded).toHaveValue('NOTEPAD.EXE\nnotepad.exe\ncalc.exe')
  await section('retention').click()
  const history = field('historyDays')
  await history.fill('')
  await expect(history).toHaveAttribute('aria-invalid','true')
  await expect(history).toHaveValue('')
  await main.getByRole('group',{name:ui.historyPresets}).getByRole('button',{name:'10 days',exact:true}).click()
  await expect(history).toHaveValue('10')
  await field('recycleDays').fill('7')
  await card('retention').getByRole('button',{name:ui.save,exact:true}).click()
  const dialog = main.getByRole('dialog',{name:ui.retention})
  await expect(dialog.getByText(/Estimated permanent removals/)).toBeVisible()
  const electronPath = await app.evaluate(() => process.execPath)
  const lock = spawn(electronPath,['-e',`
    const db = new (require('better-sqlite3'))(process.argv[1]);
    db.exec('BEGIN IMMEDIATE');
    process.stdout.write('locked');
    process.stdin.resume();
    process.stdin.once('end', () => {db.exec('ROLLBACK');db.close()});
  `,join(profile,'data','profile.sqlite')],{
    cwd:process.cwd(),env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,stdio:['pipe','pipe','pipe'],
  })
  const finished = once(lock,'exit')
  try {
    expect(await Promise.race([once(lock.stdout,'data').then(([chunk]) => String(chunk)),finished])).toBe('locked')
    await dialog.getByRole('button',{name:ui.confirm,exact:true}).click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await expect(history).toHaveValue('10')
    await expect(field('recycleDays')).toHaveValue('7')
    expect((await preferences()).historyDays).toBe(30)
  } finally {
    lock.stdin.end()
    await finished
  }
  await dialog.getByRole('button',{name:ui.confirm,exact:true}).click()
  await expect(dialog).toBeHidden()
  await expect.poll(async () => (await preferences()).historyDays).toBe(10)
  await button('cleanExpired').click()
  await main.getByRole('dialog',{name:ui.cleanExpired}).getByRole('button',{name:ui.confirm,exact:true}).click()
  await expect(main.getByRole('dialog',{name:ui.cleanExpired})).toBeHidden()
  await section('clipboardPreferences').click()
  await expect(excluded).toHaveValue('NOTEPAD.EXE\nnotepad.exe\ncalc.exe')
  await card('excludedApps').getByRole('button',{name:ui.save,exact:true}).click()
  await expect(excluded).toHaveValue('notepad.exe\ncalc.exe')
  await button('resetSection').click()
  await main.getByRole('dialog',{name:ui.resetSection}).getByRole('button',{name:ui.confirm,exact:true}).click()
  await expect(field('pause')).not.toBeChecked()
  await expect(field('maskPreviews')).toBeChecked()
  await expect(button('resetSection')).toBeFocused()
  expect((await preferences()).historyDays).toBe(10)
  await app.close()
  await launch()
  await openSettings()
  expect(await preferences()).toMatchObject({historyDays:10,recycleDays:7,excludedApps:[],closeBehavior:'tray'})
  await section('clipboardPreferences').click()
  await field('pause').check()
  await field('excludedExecutables').fill('calc.exe')
  await card('excludedApps').getByRole('button',{name:ui.save,exact:true}).click()
  await expect.poll(preferences).toMatchObject({paused:true,excludedApps:['calc.exe']})
  await button('restoreDefaults').click()
  await main.getByRole('dialog',{name:ui.restoreDefaults}).getByRole('button',{name:ui.confirm,exact:true}).click()
  await expect.poll(preferences).toMatchObject({historyDays:30,recycleDays:30,closeBehavior:'tray',paused:true,excludedApps:['calc.exe']})
})

test('saves export, folder, capture, and editable tool defaults and resets individual values',async () => {
  const info = test.info()
  await section('exportSettings').click()
  await expect(field('imageQuality')).toBeDisabled()
  await expect(button('chooseFolder')).toBeDisabled()
  await field('format').selectOption('jpeg')
  await field('imageQuality').fill('101')
  await expect(field('imageQuality')).toHaveAttribute('aria-invalid','true')
  await field('imageQuality').fill('84')
  await field('filenamePrefix').fill('MyShots')
  const exportCard = card('exportSettings')
  await exportCard.getByRole('button',{name:ui.save,exact:true}).click()
  await expect.poll(preferences).toMatchObject({exportFormat:'jpeg',exportQuality:84,exportPrefix:'MyShots'})
  await field('quickSave').check()
  const folder = await mkdtemp(join(profile,'captures-'))
  await app.evaluate(({dialog}) => {dialog.showOpenDialog = async () => ({canceled:true,filePaths:[]})})
  await button('chooseFolder').click()
  await expect(main.getByText(ui.folderCancelled)).toBeVisible()
  await app.evaluate(({dialog}, folder) => {dialog.showOpenDialog = async () => ({canceled:false,filePaths:[folder]})},folder)
  await button('chooseFolder').click()
  await expect(main.getByText(folder,{exact:true})).toBeVisible()
  await button('resetFolder').click()
  await expect(main.getByText(ui.defaultFolder,{exact:true})).toBeVisible()
  await main.getByRole('button',{name:`Reset ${ui.filenamePrefix}`}).click()
  await exportCard.getByRole('button',{name:ui.save,exact:true}).click()
  await expect.poll(preferences).toMatchObject({exportPrefix:'TAKWED',exportQuality:84})
  await section('settingsCapture').click()
  await field('overlayDim').press('End')
  await field('selectionBorder').fill('#1234aa')
  await field('dragThreshold').press('End')
  await card('captureOptions').getByRole('button',{name:ui.save,exact:true}).click()
  await expect.poll(preferences).toMatchObject({captureDefaults:{dim:.85,border:'#1234aa',threshold:18}})

  const editorCard = card('editorDefaults')
  for (const tool of ['pen','arrow','line','rectangle','ellipse','highlighter'] as const) {
    await field('editorTool').selectOption(tool)
    await field('width').press('Home')
    await field('opacity').press('Home')
    await field('color').fill('#152d74')
    await expect(editorCard.locator('svg g')).toHaveAttribute('stroke','#152d74')
  }
  await field('editorTool').selectOption('text')
  await field('fontWeight').selectOption('700')
  await field('size').press('End')
  await field('color').fill('#112233')
  await field('editorTool').selectOption('textStroke')
  await field('strokeColor').fill('#354467')
  await field('strokeWidth').press('End')
  await editorCard.getByRole('button',{name:ui.save,exact:true}).click()
  await expect.poll(preferences).toMatchObject({editorDefaults:{pen:{width:1,color:'#152d74',opacity:.05},
    text:{size:160,weight:'700',color:'#112233',stroke:'#354467',strokeWidth:12}}})
  await main.getByRole('button',{name:`Reset ${ui.textStroke}`}).click()
  await editorCard.getByRole('button',{name:ui.save,exact:true}).click()
  await expect.poll(preferences).toMatchObject({editorDefaults:{text:{size:160,strokeWidth:0}}})
  await editorCard.scrollIntoViewIfNeeded()
  await main.screenshot({path:info.outputPath('after-ltr-editor-defaults.png'),animations:'disabled'})
  await button('resetAllTools').click()
  await editorCard.getByRole('button',{name:ui.save,exact:true}).click()
  await expect.poll(preferences).toMatchObject({editorDefaults:{pen:{width:4},text:{size:24}}})
})

test('persists notification and sharing controls and opens each related workspace',async () => {
  await section('sharingSettings').click()
  await field('upload').uncheck()
  await field('systemNotices').uncheck()
  await field('toastDuration').selectOption('10')
  await expect.poll(preferences).toMatchObject({uploadEnabled:false,systemNotifications:false,toastDuration:10})
  await app.evaluate(() => {globalThis.fetch = async () => new Response(null,{status:503})})
  await button('providerConnectivity').click()
  await expect(card('uploads').getByRole('alert')).toBeVisible()
  await app.evaluate(() => {
    globalThis.fetch = async (input,request) => new Response(null,{
      status:input === 'https://basepic.com/developers' && request?.method === 'HEAD' && !request.body ? 200 : 400,
    })
  })
  await button('providerConnectivity').click()
  await expect(card('uploads').getByRole('status')).toContainText(ui.providerOnline)
  for (const key of ['providerTerms','providerPrivacy'] as const) {
    const expected = key === 'providerTerms' ? 'https://basepic.com/terms' : 'https://basepic.com/privacy'
    await app.evaluate(({shell}) => {
      shell.openExternal = async (url:string) => {
        const fixture = globalThis as typeof globalThis & {settingsTestLink?:string}
        fixture.settingsTestLink = url
      }
    })
    await button(key).click()
    await expect.poll(() => app.evaluate(() =>
      (globalThis as typeof globalThis & {settingsTestLink?:string}).settingsTestLink)).toBe(expected)
  }
  for (const key of ['vault','backups','storage','diagnostics','about'] as const) {
    await section('systemSettings').click()
    await main.getByRole('button',{name:`Open ${ui[key]}`,exact:true}).click()
    const heading = key === 'diagnostics' ? ui.healthTitle : key === 'about' ? 'TAKWED Clipboard Pro' : ui[key]
    await expect(main.getByRole('heading',{name:heading,level:1,exact:true})).toBeVisible()
    await openSettings()
  }
})

async function pressNativeChord(keys:readonly number[]) {
  const windowHandle = await app.evaluate(({BrowserWindow}) => {
    const window = BrowserWindow.getAllWindows()[0]
    window?.focus()
    return window?.getNativeWindowHandle().readBigUInt64LE().toString()
  })
  expect(windowHandle).toBeDefined()
  const {stdout} = await runFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
    Add-Type @'
    using System;
    using System.Runtime.InteropServices;
    public static class SettingsKeys {
      [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
      [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
      [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    }
'@
    if ([SettingsKeys]::GetForegroundWindow().ToInt64() -ne ${windowHandle}) {
      [void][SettingsKeys]::SetForegroundWindow([IntPtr]${windowHandle})
      Start-Sleep -Milliseconds 150
    }
    if ([SettingsKeys]::GetForegroundWindow().ToInt64() -ne ${windowHandle}) { Write-Output 'no-foreground'; exit 0 }
    foreach ($key in @(${keys.join(',')})) { [SettingsKeys]::keybd_event($key,0,0,[UIntPtr]::Zero) }
    foreach ($key in @(${[...keys].reverse().join(',')})) { [SettingsKeys]::keybd_event($key,0,2,[UIntPtr]::Zero) }
    Write-Output 'sent'
  `],{windowsHide:true})
  return stdout.trim() === 'sent'
}

async function holdOsShortcut() {
  const process = spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
    Add-Type @'
    using System;
    using System.Runtime.InteropServices;
    public static class OtherApplication {
      [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);
      [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr window, int id);
    }
'@
    if (![OtherApplication]::RegisterHotKey([IntPtr]::Zero,42,3,120)) { throw 'Cannot reserve Ctrl+Alt+F9' }
    try {
      [Console]::WriteLine('registered')
      [Console]::Out.Flush()
      [void][Console]::ReadLine()
    } finally { [void][OtherApplication]::UnregisterHotKey([IntPtr]::Zero,42) }
  `],{windowsHide:true,stdio:['pipe','pipe','pipe']})
  const finished = once(process,'exit')
  const release = async () => {process.stdin.end();await finished}
  try {
    expect(await Promise.race([once(process.stdout,'data').then(([value]) => String(value).trim()),finished])).toBe('registered')
    return release
  } catch (error) {
    await release()
    throw error
  }
}

test('native shortcut replacement, conflict, recorder, reset, category and restart',async () => {
  const info = test.info()
  const defaultPaste = 'Control+Shift+Space'
  const next = 'Control+Alt+V'
  const unavailable = 'Control+Alt+F9'
  const edit = () => main.getByRole('button',{name:`Edit shortcut for ${ui.pasteShortcut}`,exact:true})
  const dialog = main.getByRole('dialog',{name:ui.recordShortcut})
  const registered = (key:string) => app.evaluate(({globalShortcut},key) => globalShortcut.isRegistered(key),key)
  const arm = async () => {
    await main.bringToFront()
    await edit().click()
    await expect(dialog.getByText(ui.recordingPrompt)).toBeVisible()
  }
  await section('shortcuts').click()
  const defaultAvailable = await registered(defaultPaste)
  const old = defaultAvailable ? defaultPaste : 'Control+Shift+F11'
  if (!defaultAvailable) {
    info.annotations.push({type:'OS contention',description:'Windows already reserved the default Quick Paste chord. A free chord was used as the baseline.'})
    await arm()
    await main.keyboard.press(old)
    await dialog.getByRole('button',{name:ui.confirmShortcut}).click()
    await expect(dialog).toBeHidden()
  }
  expect(await registered(old)).toBe(true)
  await arm()
  await main.keyboard.press('Control+Shift+Digit1')
  await expect(dialog.locator('.settings-recorder-stage .settings-chord')).toHaveText('Ctrl + Shift + 1')
  await dialog.getByRole('button',{name:ui.recordAgain}).click()
  await expect(dialog.getByText(ui.recordingPrompt)).toBeVisible()
  await main.keyboard.press('Control+Shift+V')
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.HOTKEY_EDITING)
  await main.keyboard.press('Alt+Shift+F12')
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.HOTKEY_RESERVED)
  const injected = await pressNativeChord([0x11,0x10,defaultAvailable ? 0x20 : 0x7a])
  if (!injected) {
    info.annotations.push({type:'OS foreground',description:'Windows denied foreground. Recorder input was sent through Playwright.'})
    await main.keyboard.press(old)
  }
  await expect(dialog.locator('.settings-recorder-stage .settings-chord')).toHaveText(defaultAvailable ? 'Ctrl + Shift + Space' : 'Ctrl + Shift + F11')
  expect(await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length)).toBe(1)
  expect(await registered(old)).toBe(true)
  await main.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(edit()).toBeFocused()

  await arm()
  await main.keyboard.press('Control+Alt+Shift+S')
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.HOTKEY_DUPLICATE)
  await expect(dialog.getByRole('button',{name:ui.confirmShortcut})).toBeDisabled()
  await dialog.getByRole('button',{name:ui.recordAgain}).click()
  await expect(dialog.getByText(ui.recordingPrompt)).toBeVisible()
  const release = await holdOsShortcut()
  try {
    await main.keyboard.press(unavailable)
    await dialog.getByRole('button',{name:ui.confirmShortcut}).click()
    await expect(dialog.getByRole('alert')).toHaveText(en.errors.HOTKEY_CONFLICT)
    expect(await registered(old)).toBe(true)
    expect((await preferences()).pasteShortcut).toBe(old)
  } finally {await release()}
  await dialog.getByRole('button',{name:ui.recordAgain}).click()
  await expect(dialog.getByText(ui.recordingPrompt)).toBeVisible()
  await main.keyboard.press('Control+Alt+V')
  await expect(dialog.locator('.settings-recorder-stage .settings-chord')).toHaveText('Ctrl + Alt + V')
  await main.screenshot({path:info.outputPath('after-ltr-shortcut-recorder.png'),animations:'disabled'})
  await dialog.getByRole('button',{name:ui.confirmShortcut}).click()
  await expect(dialog).toBeHidden()
  expect(await registered(old)).toBe(false)
  expect(await registered(next)).toBe(true)
  if (await pressNativeChord([0x11,0x12,0x56])) {
    await expect.poll(() => app.windows().some(window => window.url().includes('view=popup'))).toBe(true)
    const popup = app.windows().find(window => window.url().includes('view=popup'))
    await popup?.keyboard.press('Escape')
  } else {
    info.annotations.push({type:'OS foreground',description:'Windows denied the guarded native Quick Paste input.'})
  }
  await main.bringToFront()
  const category = await main.evaluate(() => window.takwed.createCategory({name:'QA category',parent:null}))
  expect(category.ok).toBe(true)
  for (const [label,chord] of [[ui.openWindow,'Alt+Shift+F8'],[ui.toggleCapture,'Alt+Shift+F7'],[ui.lockVault,'Alt+Shift+F6']] as const) {
    await main.getByRole('button',{name:`Record shortcut for ${label}`,exact:true}).click()
    await expect(dialog.getByText(ui.recordingPrompt)).toBeVisible()
    await main.keyboard.press(chord)
    await dialog.getByRole('button',{name:ui.confirmShortcut}).click()
    await expect(dialog).toBeHidden()
    expect(await registered(chord)).toBe(true)
  }
  await button('addShortcut').click()
  await expect(dialog.getByText(ui.recordingPrompt)).toBeVisible()
  await main.keyboard.press('Alt+Shift+F10')
  await dialog.getByRole('button',{name:ui.confirmShortcut}).click()
  await expect(dialog).toBeHidden()
  expect(await registered('Alt+Shift+F10')).toBe(true)
  await app.close()
  await launch()
  await openSettings()
  await section('shortcuts').click()
  expect(await registered(next)).toBe(true)
  expect(await registered('Alt+Shift+F10')).toBe(true)
  await main.getByRole('button',{name:'Clear shortcut for QA category',exact:true}).click()
  await main.getByRole('dialog',{name:ui.clearShortcut}).getByRole('button',{name:ui.confirm,exact:true}).click()
  await expect.poll(() => registered('Alt+Shift+F10')).toBe(false)
  await button('resetBuiltins').click()
  const reset = main.getByRole('dialog',{name:ui.resetBuiltins})
  await reset.getByRole('button',{name:ui.confirm,exact:true}).click()
  await expect.poll(async () => await registered(defaultPaste) ||
    await reset.getByRole('alert').isVisible()).toBe(true)
  if (await registered(defaultPaste)) {
    await expect.poll(() => registered(defaultPaste)).toBe(true)
    expect(await registered(next)).toBe(false)
  } else {
    await expect(reset.getByRole('alert')).toHaveText(en.errors.HOTKEY_CONFLICT)
    expect(await registered(next)).toBe(true)
  }
  expect(await registered('Alt+Shift+F8')).toBe(true)
})
