import { expect, test, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let client: ElectronApplication
let profile: string
let main: Page
async function launch() {
  client = await _electron.launch({
    args: ['.', '--takwed-test-profile', '--user-data-dir=' + profile],
    timeout: 20_000,
  })
  main = await client.firstWindow()
}
test.beforeEach(async () => {
  profile = await mkdtemp(join(tmpdir(),'takwed-e2e-'))
  await launch()
})
test.afterEach(async () => {
  await client?.close()
  if (profile) await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150})
})

async function onboard() {
  const onboarding = main.getByRole('dialog',{name:'Set up your workspace'})
  await expect(onboarding).toBeVisible()
  await onboarding.getByRole('checkbox').uncheck()
  await onboarding.getByRole('button',{name:'Start using TAKWED'}).click()
  await expect(onboarding).toBeHidden()
}
const navigate = (name: string) => main.getByRole('navigation').getByRole('button',{name,exact:true}).click()

test('scrolls settings with the mouse in both layout directions',async () => {
  await onboard()
  await client.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0]?.setSize(820,580))
  await navigate('Settings')
  await main.getByLabel('Theme',{exact:true}).selectOption('light')
  await expect(main.locator('html')).toHaveAttribute('data-theme','light')

  const content = main.locator('.page')
  const verifyScroll = async (lastSection: string, direction: 'ltr' | 'rtl') => {
    await content.evaluate(element => {element.scrollTop = 0})
    const layout = await content.evaluate(element => {
      const bounds = element.getBoundingClientRect()
      return {
        overflow: element.scrollHeight - element.clientHeight,
        bottom: bounds.bottom,
        viewport: window.innerHeight,
        gutter: bounds.width - element.clientWidth,
      }
    })
    expect(layout.bottom).toBeLessThanOrEqual(layout.viewport + 1)
    expect(layout.overflow).toBeGreaterThan(0)
    expect(layout.gutter).toBeGreaterThan(0)
    await main.getByRole('heading',{name:lastSection,exact:true}).waitFor()
    await main.getByRole('heading',{level:1}).hover()
    await main.mouse.wheel(0,3000)
    await expect.poll(() => content.evaluate(element =>
      element.scrollHeight - element.clientHeight - element.scrollTop)).toBeLessThanOrEqual(1)
    await expect(main.getByRole('heading',{name:lastSection,exact:true})).toBeInViewport()

    const thumb = await content.evaluate((element, dir) => {
      const bounds = element.getBoundingClientRect()
      const gutter = bounds.width - element.clientWidth
      const halfThumb = element.clientHeight ** 2 / element.scrollHeight / 2
      return {
        x: dir === 'rtl' ? bounds.left + gutter / 2 : bounds.right - gutter / 2,
        start: bounds.bottom - halfThumb,
        end: bounds.top + halfThumb,
      }
    },direction)
    await main.mouse.move(thumb.x,thumb.start)
    await main.mouse.down()
    await main.mouse.move(thumb.x,thumb.end,{steps:8})
    await main.mouse.up()
    await expect.poll(() => content.evaluate(element => element.scrollTop)).toBeLessThanOrEqual(1)
    await main.screenshot({path:test.info().outputPath(`settings-scroll-${direction}.png`),animations:'disabled'})
  }

  const categories = main.getByRole('navigation',{name:'Settings categories'})
  await categories.getByRole('button',{name:'Global shortcuts',exact:true}).click()
  await verifyScroll('Category shortcuts','ltr')
  await categories.getByRole('button',{name:'Appearance',exact:true}).click()
  await main.getByLabel('Theme',{exact:true}).selectOption('dark')
  await main.getByLabel('Language',{exact:true}).selectOption('ar-EG')
  await expect(main.locator('html')).toHaveAttribute('dir','rtl')
  await expect(main.locator('html')).toHaveAttribute('data-theme','dark')
  await main.getByRole('navigation',{name:'أقسام الإعدادات'}).getByRole('button',{name:'الاختصارات العامة',exact:true}).click()
  await verifyScroll('اختصارات الفئات','rtl')
})

test('opens sandboxed desktop and switches locale and theme live',async () => {
  await onboard()
  await expect(main.getByRole('heading',{name:'Keep what you copy.'})).toBeVisible()
  const englishControl = await main.getByRole('button',{name:'Close',exact:true}).boundingBox()
  const profileInfo = await client.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    return (window?.webContents as unknown as {getLastWebPreferences():Electron.WebPreferences} | undefined)?.getLastWebPreferences()
  })
  expect(profileInfo?.sandbox).toBe(true)
  expect(profileInfo?.nodeIntegration).toBe(false)
  expect(profileInfo?.contextIsolation).toBe(true)
  expect(await main.evaluate(() => typeof (window as unknown as {require?:unknown}).require)).toBe('undefined')
  await navigate('Settings')
  await main.getByLabel('Theme',{exact:true}).selectOption('light')
  await expect(main.locator('html')).toHaveAttribute('data-theme','light')
  await navigate('Overview')
  await main.screenshot({path:test.info().outputPath('workspace-en-light.png'),animations:'disabled'})
  await navigate('Settings')
  await main.getByLabel('Theme',{exact:true}).selectOption('dark')
  await expect(main.locator('html')).toHaveAttribute('data-theme','dark')
  await navigate('Overview')
  await main.screenshot({path:test.info().outputPath('workspace-en-dark.png'),animations:'disabled'})
  await navigate('Settings')
  await main.getByLabel('Language',{exact:true}).selectOption('ar-EG')
  await expect(main.locator('html')).toHaveAttribute('dir','rtl')
  await expect(main.getByRole('heading',{name:'الإعدادات',exact:true})).toBeVisible()
  const arabicControl = await main.getByRole('button',{name:'إغلاق',exact:true}).boundingBox()
  expect(englishControl!.x).toBeGreaterThan(600)
  expect(arabicControl!.x).toBeLessThan(30)
  await main.getByRole('navigation').getByRole('button',{name:'نظرة عامة',exact:true}).click()
  await main.screenshot({path:test.info().outputPath('workspace-ar-dark.png'),animations:'disabled'})
  await main.getByRole('navigation').getByRole('button',{name:'الإعدادات',exact:true}).click()
  await main.getByLabel('السمة',{exact:true}).selectOption('light')
  await expect(main.locator('html')).toHaveAttribute('data-theme','light')
  await main.getByRole('navigation').getByRole('button',{name:'نظرة عامة',exact:true}).click()
  await client.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0]?.setSize(820,580))
  await expect(main.getByRole('heading',{name:'احتفظ بما تنسخه.'})).toBeVisible()
  expect(await main.locator('.page').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await main.screenshot({path:test.info().outputPath('workspace-ar-light-minimum.png'),animations:'disabled'})
 })

test('persists independent library items and restores recycled content',async () => {
  await onboard()
  await navigate('Library')
  await main.getByRole('button',{name:'New item',exact:true}).click()
  const editor=main.getByRole('dialog')
  await editor.getByLabel('Title').fill('QA local fixture')
  await editor.getByLabel('Content').fill('Reusable Arabic text العربية and English.')
  await editor.getByRole('button',{name:'Save',exact:true}).click()
  await expect(main.getByText('QA local fixture',{exact:true})).toBeVisible()
  await main.keyboard.press('Control+k')
  const palette=main.getByRole('dialog',{name:'Search workspace'})
  await palette.getByRole('searchbox').fill('Reusable')
  await expect(palette.getByRole('heading',{name:'Library results'})).toBeVisible()
  await expect(palette.getByRole('button',{name:'QA local fixture'})).toBeVisible()
  await main.keyboard.press('Escape')
  await expect(palette).toBeHidden()
  await main.getByRole('button',{name:'Add to favorites'}).click()
  await navigate('Favorites')
  await expect(main.getByText('QA local fixture',{exact:true})).toBeVisible()
  await client.close()
  await launch()
  await navigate('Library')
  await expect(main.getByText('QA local fixture',{exact:true})).toBeVisible()
  await main.locator('article').filter({hasText:'QA local fixture'}).getByRole('button',{name:'Item details'}).click()
  await main.locator('.record-menu').getByRole('menuitem',{name:'Delete',exact:true}).click()
  await main.getByRole('dialog').getByRole('button',{name:'Confirm'}).click()
  await expect(main.getByText('No saved items here')).toBeVisible()
  await navigate('Recycle Bin')
  await main.getByRole('button',{name:'Restore',exact:true}).click()
  await navigate('Library')
  await expect(main.getByText('QA local fixture',{exact:true})).toBeVisible()
 })

const overlayPages = () => client.windows().filter(page => page.url().endsWith('view=overlay'))

async function waitForOverlays(count:number) {
  await expect.poll(() => client.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()
    .filter(window => window.isVisible() && window.webContents.getURL().endsWith('view=overlay')).length)).toBe(count)
  const pages = overlayPages()
  expect(pages).toHaveLength(count)
  return pages
}

test('opens Quick Paste and captures a region and every connected screen at native resolution',async () => {
  test.setTimeout(90_000)
  await onboard()
  const popupReady=client.waitForEvent('window')
  await main.getByRole('button',{name:'Quick Paste',exact:false}).first().click()
  const popup=await popupReady
  await expect(popup.getByRole('searchbox')).toBeFocused()
  await popup.keyboard.press('Escape')
  await navigate('Settings')
  await main.getByRole('navigation',{name:'Settings categories'}).getByRole('button',{name:'Screenshot export',exact:true}).click()
  const exportSettings=main.locator('.settings-card').filter({has:main.getByRole('heading',{name:'Quick Save',exact:true})})
  await exportSettings.getByRole('switch',{name:'Quick Save',exact:true}).check()
  await client.evaluate(({dialog},folder) => {
    dialog.showOpenDialog=async () => ({canceled:false,filePaths:[folder]})
  },profile)
  await exportSettings.getByRole('button',{name:'Choose Quick Save folder'}).click()
  await expect(exportSettings.getByRole('button',{name:'Use default folder'})).toBeVisible()
  const displays=await client.evaluate(({screen}) => {
    const primary=screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map(display => ({
      primary:display.id === primary,bounds:display.bounds,pixels:screen.dipToScreenRect(null,display.bounds),
    }))
  })
  await main.getByRole('button',{name:'Maximize',exact:true}).click()
  await expect(main.getByRole('button',{name:'Restore window',exact:true})).toBeVisible()
  const primary = displays.find(display => display.primary)!
  for (const {display,full} of [{display:primary,full:false},...displays.map(display => ({display,full:true}))]) {
    await main.getByRole('button',{name:'Capture screenshot',exact:true}).first().click()
    const pages=await waitForOverlays(displays.length)
    const windows=await Promise.all(pages.map(async page => ({
      page,bounds:await (await client.browserWindow(page)).evaluate(win => win.getBounds()),
    })))
    const overlay=windows.find(({bounds}) => bounds.x === display.bounds.x && bounds.y === display.bounds.y &&
      bounds.width === display.bounds.width && bounds.height === display.bounds.height)?.page
    expect(overlay,JSON.stringify({expected:display.bounds,actual:windows.map(window => window.bounds)})).toBeDefined()
    if (!overlay) throw new Error('Screen overlay was not placed on its display')
    await expect(overlay.locator('.capture-background')).toBeVisible()
    const editorReady=client.waitForEvent('window')
    if (full) await overlay.mouse.click(150,150)
    else {
      await overlay.mouse.move(150,150)
      await overlay.mouse.down()
      await overlay.mouse.move(350,260,{steps:5})
      await overlay.mouse.up()
    }
    const editor=await editorReady
    await expect(editor.getByRole('button',{name:'Save As'})).toBeVisible()
    await expect.poll(() => overlayPages().length).toBe(0)
    const output=(await editor.locator('.editor-dimension').innerText()).match(/(\d+) × (\d+)/)
    expect(output).toBeTruthy()
    if (full) expect(output?.slice(1).map(Number)).toEqual([display.pixels.width,display.pixels.height])
    else {
      expect(Math.abs(Number(output?.[1]) - 200*display.pixels.width/display.bounds.width)).toBeLessThanOrEqual(2)
      expect(Math.abs(Number(output?.[2]) - 110*display.pixels.height/display.bounds.height)).toBeLessThanOrEqual(2)
    }
    await editor.getByRole('button',{name:'Rectangle'}).click()
    const area=await editor.locator('.editor-canvas-stack').boundingBox()
    expect(area).toBeTruthy()
    await editor.mouse.move(area!.x+15,area!.y+15)
    await editor.mouse.down()
    await editor.mouse.move(area!.x+55,area!.y+50,{steps:4})
    await editor.mouse.up()
    await expect(editor.getByRole('button',{name:'Undo'})).toBeEnabled()
    await editor.getByRole('button',{name:'Undo'}).click()
    await expect(editor.getByRole('button',{name:'Redo'})).toBeEnabled()
    await editor.getByRole('button',{name:'Redo'}).click()
    await expect(editor.getByRole('button',{name:'Undo'})).toBeEnabled()
    if (!full) {
      const target=join(profile,'fixture-export.png')
      await client.evaluate(({dialog},file) => {
        dialog.showSaveDialog=async () => ({canceled:false,filePath:file})
      },target)
      await editor.getByRole('button',{name:'Save As'}).click()
      await expect(editor.getByRole('status').filter({hasText:'Saved'})).toBeVisible()
      const png=await readFile(target)
      expect(png.subarray(1,4).toString('ascii')).toBe('PNG')
      expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual(output?.slice(1).map(Number))
      await editor.getByRole('button',{name:'Quick Save',exact:true}).click()
      await expect.poll(async () => {
        const fs=await import('node:fs/promises')
        return (await fs.readdir(profile)).filter(file => /^TAKWED_.*\.png$/.test(file)).length
      }).toBe(1)
    }
    await editor.getByRole('button',{name:'Close',exact:true}).click()
    await editor.getByRole('button',{name:'Confirm'}).click()
  }
})

test('joins display tiles at physical coordinates and discards the session when the layout changes',async () => {
  await onboard()
  await client.evaluate(({app,screen}) => {
    const display=screen.getPrimaryDisplay()
    const left={...display,id:1,bounds:{x:0,y:0,width:350,height:280}}
    const right={...display,id:2,bounds:{x:350,y:60,width:400,height:280}}
    screen.getAllDisplays=() => [left,right]
    screen.dipToScreenRect=(_window,box) => box.x === 0
      ? {x:0,y:0,width:700,height:560}
      : {x:700,y:120,width:400,height:280}
    const require = process.getBuiltinModule('node:module')!.createRequire(app.getAppPath()+'/package.json')
    const addon = require(app.getAppPath()+'/native/build/Release/takwed_native.node') as import('../../src/main/native').NativeBridge
    addon.captureDisplay = async (x,y,width,height) => {
      const rgb = Buffer.from(x === 0 ? [240,10,5] : [5,30,240])
      const pixels = Buffer.alloc(width*height*3,rgb)
      return {x,y,width,height,pixels}
    }
  })
  const open = () => main.evaluate(() => window.takwed.startCapture())
  expect(await open()).toMatchObject({ok:true})
  const pages=await waitForOverlays(2)
  const frames=await Promise.all(pages.map(async page => ({
    page,frame:await page.evaluate(async () => {
      const result=await window.takwed.captureSession()
      if (!result.ok || !result.data) throw new Error('Missing fixture frame')
      return result.data
    }),
  })))
  const left=frames.find(({frame}) => frame.width === 700)!
  const right=frames.find(({frame}) => frame.width === 400)!
  const selection={id:left.frame.id,drag:{start:{x:0.75,y:0.125},end:{x:1.25,y:0.5}}}
  expect(await right.page.evaluate(input => window.takwed.confirmRegion(input),selection))
    .toMatchObject({ok:false,error:{code:'CAPTURE_UNAVAILABLE'}})
  const viewport = await left.page.evaluate(() => ({width:innerWidth,height:innerHeight}))
  await left.page.mouse.move(viewport.width*0.75,viewport.height*0.125)
  await left.page.mouse.down()
  await left.page.mouse.move(viewport.width*1.25,viewport.height*0.5,{steps:4})
  await expect(left.page.locator('.capture-dimensions')).toHaveText('350 × 210')
  await expect(right.page.locator('.capture-selection')).toBeVisible()
  await expect(right.page.locator('.capture-dimensions')).toHaveCount(0)
  const editorReady=client.waitForEvent('window')
  await left.page.mouse.up()
  const editor=await editorReady
  await expect(editor.locator('.editor-dimension')).toContainText('350 × 210')
  const pixels=await editor.evaluate(async () => {
    const result=await window.takwed.captureSession()
    if (!result.ok || !result.data) throw new Error('Missing editor frame')
    const image = new Image()
    image.src = result.data.url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')!
    context.drawImage(image,0,0)
    return [[40,20],[190,20],[190,70]].map(([x,y]) => Array.from(context.getImageData(x!,y!,1,1).data))
  })
  expect(pixels).toEqual([[240,10,5,255],[0,0,0,0],[5,30,240,255]])
  await editor.getByRole('button',{name:'Close',exact:true}).click()
  await expect.poll(() => editor.isClosed()).toBe(true)

  expect(await open()).toMatchObject({ok:true})
  await waitForOverlays(2)
  await client.evaluate(({screen}) => { screen.emit('display-removed') })
  await expect.poll(() => overlayPages().length).toBe(0)
  await expect(main.getByRole('alert')).toContainText('The display layout changed')
  await client.evaluate(({app}) => {
    const require = process.getBuiltinModule('node:module')!.createRequire(app.getAppPath()+'/package.json')
    const addon = require(app.getAppPath()+'/native/build/Release/takwed_native.node') as import('../../src/main/native').NativeBridge
    const capture = addon.captureDisplay!
    addon.captureDisplay = (x,y,width,height) => x === 0
      ? capture(x,y,width,height) : Promise.reject(new Error('Fixture display unavailable'))
  })
  expect(await open()).toMatchObject({ok:true})
  const reopened=await waitForOverlays(2)
  const result = await Promise.all(reopened.map(async page => ({
    page,frame:await page.evaluate(() => window.takwed.captureSession()),
  })))
  const failed = result.find(({frame}) => frame.ok && !frame.data)?.page
  const available = result.find(({frame}) => frame.ok && frame.data)?.page
  if (!failed || !available) throw new Error('Expected one available display and one failed display')
  await expect(available.locator('.capture-background')).toBeVisible()
  await expect(failed.locator('.capture-hint')).toContainText('This screen could not be captured')
  await failed.keyboard.down('Escape').catch(error => {
    if (!failed.isClosed()) throw error
  })
  await expect.poll(() => overlayPages().length).toBe(0)
})



test('protects credentials and restores a portable backup with a new PIN',async () => {
  await onboard()
  await navigate('Password Vault')
  await main.getByRole('button',{name:'Set up PIN'}).click()
  let form=main.getByRole('dialog')
  await form.getByLabel('PIN',{exact:true}).fill('617493')
  await form.getByLabel('Confirm PIN').fill('617493')
  await form.getByRole('button',{name:'Save',exact:true}).click()
  await expect(main.getByText('Vault unlocked',{exact:true})).toBeVisible()
  await main.getByRole('button',{name:'New credential'}).click()
  form=main.getByRole('dialog')
  await form.getByLabel('Title').fill('Fixture credential')
  await form.getByLabel('Username').fill('fixture-user')
  const password='test-fixture-password-never-in-normal-dom'
  await form.getByLabel('Password',{exact:true}).fill(password)
  await form.getByRole('button',{name:'Save',exact:true}).click()
  await expect(main.getByText('Fixture credential')).toBeVisible()
  await expect(main.locator('body')).not.toContainText(password)
  await navigate('Backup & Restore')
  const backup=join(profile,'fixture.tkwbackup')
  await client.evaluate(({dialog},file) => {
    dialog.showSaveDialog=async () => ({canceled:false,filePath:file})
    dialog.showOpenDialog=async () => ({canceled:false,filePaths:[file]})
  },backup)
  await main.getByRole('button',{name:'Create encrypted backup'}).click()
  form=main.getByRole('dialog')
  const passphrase='test fixture long portable passphrase'
  await form.getByLabel('Backup passphrase',{exact:true}).fill(passphrase)
  await form.getByLabel('Repeat passphrase').fill(passphrase)
  await form.getByRole('button',{name:'Save',exact:true}).click()
  await expect(form).toBeHidden({timeout:15_000})
  await navigate('Notifications')
  await expect(main.getByRole('main').getByText('Encrypted backup verified and saved.')).toBeVisible()
  await navigate('Password Vault')
  await main.getByRole('button',{name:'Lock vault',exact:true}).click()
  await expect(main.getByText('Vault locked',{exact:true})).toBeVisible()
  await navigate('Backup & Restore')
  await main.getByRole('button',{name:'Choose backup file'}).click()
  form=main.getByRole('dialog')
  await form.getByLabel('Backup passphrase',{exact:true}).fill(passphrase)
  await form.getByRole('button',{name:'Choose backup file',exact:true}).click()
  const lockedPreview=main.getByRole('dialog',{name:'Backup contents'})
  await expect(lockedPreview).toBeVisible({timeout:15_000})
  await lockedPreview.getByLabel('New vault PIN, if required').fill('158390')
  await expect(lockedPreview.getByRole('button',{name:/^Merge/})).toBeDisabled()
  await expect(lockedPreview.getByText(/Unlock the current password vault/)).toBeVisible()
  await expect(lockedPreview.getByRole('button',{name:'Replace local workspace'})).toBeEnabled()
  await lockedPreview.getByRole('button',{name:'Close',exact:true}).click()
  await navigate('Password Vault')
  await main.getByRole('button',{name:'Reset vault'}).click()
  await main.getByRole('dialog').getByLabel('Reset confirmation phrase').fill('RESET VAULT')
  await main.getByRole('dialog').getByRole('button',{name:'Confirm'}).click()
  await expect(main.getByText('No credentials stored')).toBeVisible()
  await navigate('Backup & Restore')
  await main.getByRole('button',{name:'Choose backup file'}).click()
  form=main.getByRole('dialog')
  await form.getByLabel('Backup passphrase',{exact:true}).fill(passphrase)
  await form.getByRole('button',{name:'Choose backup file'}).click()
  await expect(main.getByRole('dialog',{name:'Backup contents'})).toBeVisible({timeout:15_000})
  await main.getByLabel('New vault PIN, if required').fill('158390')
  await main.getByRole('button',{name:'Replace local workspace'}).click()
  await main.getByRole('dialog').getByRole('button',{name:'Confirm'}).click()
  await expect(main.getByText('Restored',{exact:true})).toBeVisible()
  await navigate('Password Vault')
  await expect(main.getByText('Fixture credential')).toBeVisible()
  await expect(main.getByText('Vault locked',{exact:true})).toBeVisible()
  await main.getByRole('button',{name:'Unlock',exact:true}).click()
  form=main.getByRole('dialog')
  await form.getByLabel('PIN',{exact:true}).fill('158390')
  await form.getByRole('button',{name:'Unlock',exact:true}).click()
  await expect(main.getByText('Vault unlocked',{exact:true})).toBeVisible()
  await main.getByRole('button',{name:'Change PIN',exact:true}).click()
  form=main.getByRole('dialog')
  await form.getByLabel('Current PIN',{exact:true}).fill('158390')
  await form.getByLabel('New PIN',{exact:true}).fill('1957')
  await form.getByLabel('Confirm PIN',{exact:true}).fill('1957')
  await form.getByRole('button',{name:'Save',exact:true}).click()
  await expect(main.getByText('Vault locked',{exact:true})).toBeVisible()
  await main.getByRole('button',{name:'Unlock',exact:true}).click()
  form=main.getByRole('dialog')
  await form.getByLabel('PIN',{exact:true}).fill('1957')
  await form.getByRole('button',{name:'Unlock',exact:true}).click()
  await expect(main.getByText('Vault unlocked',{exact:true})).toBeVisible()
})

test('persists grouped history through the live clipboard fixture',async () => {
  const token=process.env.TAKWED_CLIPBOARD_FIXTURE_TOKEN
  const expected=Number(process.env.TAKWED_CLIPBOARD_FIXTURE_SEQUENCE)
  test.skip(!token || !Number.isSafeInteger(expected),'Run through the guarded native clipboard fixture.')
  await client.close()
  client = await _electron.launch({
    args:['.','--takwed-test-profile','--takwed-clipboard-fixture','--user-data-dir='+profile],
  })
  main=await client.firstWindow()
  await onboard()
  await navigate('Clipboard History')
  const typed=main.locator('.record-title').filter({hasText:token!})
  for (const [index, suffix] of ['', '', ' second', ' third', ''].entries()) {
    await client.evaluate(async ({clipboard,ClipboardItem}, info) => {
      const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd() + '/package.json')
      const bridge=require('./native/build/Release/takwed_native.node') as {sequence():number}
      if (info.index === 0 && bridge.sequence() !== info.expected) throw new Error('Clipboard changed before the test')
      const prior=await clipboard.readText()
      if (info.index > 0 && !prior.startsWith(info.token)) throw new Error('Clipboard changed during the test')
      const blocked = new Blob([new Uint8Array(4)])
      await clipboard.write([new ClipboardItem({
        'text/plain':info.token+info.suffix,
        'electron application/osclipboard;format="CanIncludeInClipboardHistory"':blocked,
        'electron application/osclipboard;format="CanUploadToCloudClipboard"':blocked,
      })])
    },{index,expected,suffix,token:token!})
    const rows=index===0 || index===1 ? 1 : index
    await expect(typed).toHaveCount(rows)
    await main.waitForTimeout(100)
  }
  await expect(main.getByText(token!,{exact:true})).toHaveCount(2)
  const persisted=await client.evaluate((_electron,file) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Database=require('better-sqlite3') as typeof import('better-sqlite3')
    const db=new Database(file,{readonly:true})
    try {
      return db.prepare('SELECT consecutive_copy_count AS count FROM clipboard_history ORDER BY rowid').all()
    } finally {db.close()}
  },join(profile,'data','profile.sqlite'))
  expect(persisted).toEqual([{count:2},{count:1},{count:1},{count:1}])
})
