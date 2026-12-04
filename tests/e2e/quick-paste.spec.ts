import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import en from '../../locales/desktop.en-US.json' with {type:'json'}
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}

const english = en.desktop
const fixtureToken = process.env.TAKWED_CLIPBOARD_FIXTURE_TOKEN
const fixtureSequence = Number(process.env.TAKWED_CLIPBOARD_FIXTURE_SEQUENCE)
const dialogButton = (page:Page,key:keyof typeof english) => page.getByRole('button',{name:english[key],exact:true})
let app:ElectronApplication
let main:Page
let profile:string

test.beforeEach(async () => {
  const interactive = test.info().title.includes('guarded external target')
  test.skip(interactive && process.env.TAKWED_INTERACTIVE_FOCUS !== '1','Run with -InteractiveQuickPaste and activate the synthetic destination.')
  profile = await mkdtemp(join(tmpdir(),'takwed-popup-audit-'))
  const live = test.info().title.includes('guarded Windows clipboard')
  const args = ['.','--takwed-test-profile','--user-data-dir='+profile]
  if (live) args.push('--takwed-clipboard-fixture')
  if (interactive) args.push('--takwed-shortcut-fixture')
  app = await _electron.launch({args})
  main = await app.firstWindow()
  const onboarding = main.getByRole('dialog')
  await onboarding.getByRole('combobox').selectOption('en-US')
  await dialogButton(main,'startHere').click()
  await expect(onboarding).toBeHidden()
  await main.evaluate(() => window.takwed.updateSettings({theme:'light',systemNotifications:false}))
})

test.afterEach(async () => {
  await app?.close()
  if (profile?.startsWith(join(tmpdir(),'takwed-popup-audit-'))) {
    await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150})
  }
})

async function open() {
  const fresh = app.waitForEvent('window')
  await dialogButton(main,'quickPaste').click()
  const popup = await fresh
  await expect(popup.getByRole('searchbox')).toBeFocused()
  return popup
}

async function insertHistory(text:string) {
  return app.evaluate((_electron, data) => {
    const require = process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Sqlite = require('better-sqlite3') as typeof import('better-sqlite3')
    const db = new Sqlite(data.profile+'/data/profile.sqlite')
    const id = crypto.randomUUID()
    const stamp = new Date().toISOString()
    try {
      db.prepare(`INSERT INTO clipboard_history
        (id,item_type,safe_preview,search_preview,search_text,content_text,fingerprint,first_copied_at,last_copied_at,expires_at,created_at)
        VALUES (?,'text',?,?,?,?,?,?,?,'2099-01-01',?)`).run(id,data.text,data.text,data.text,data.text,id,stamp,stamp,stamp)
      return id
    } finally {db.close()}
  },{profile,text})
}

test('searches nested library, favors, pins, refreshes and renders four Windows variants',async () => {
  await main.evaluate(async () => {
    const root = await window.takwed.createCategory({name:'Hosting',parent:null})
    if (!root.ok) throw new Error(root.error.code)
    const child = await window.takwed.createCategory({name:'DNS سجلات',parent:root.data,color:'brand.emerald'})
    if (!child.ok) throw new Error(child.error.code)
    const leaf = await window.takwed.createCategory({name:'Name Servers',parent:child.data})
    if (!leaf.ok) throw new Error(leaf.error.code)
    const item = await window.takwed.createItem({title:'QA mixed DNS',type:'code',
      value:'المضيف ns1.example.test\n    A 192.0.2.49',category:leaf.data})
    if (!item.ok) throw new Error(item.error.code)
  })
  const popup = await open()
  await expect(popup.getByText(english.emptyHistory,{exact:true})).toBeVisible()
  await dialogButton(popup,'library').click()
  await popup.getByRole('button',{name:'Hosting',exact:true}).click()
  await popup.getByRole('button',{name:'DNS سجلات',exact:true}).click()
  await popup.getByRole('button',{name:'Name Servers',exact:true}).click()
  await expect(popup.getByRole('combobox',{name:english.category,exact:true}))
    .toHaveAttribute('title','Hosting / DNS سجلات / Name Servers')
  const search = popup.getByRole('searchbox')
  await search.fill('recently unjoined words')
  await search.fill('المضيف ns1.example.test')
  const record = popup.locator('.record').filter({hasText:'QA mixed DNS'})
  await expect(record).toHaveCount(1)
  await record.getByRole('button',{name:english.star,exact:true}).click()
  await record.click({button:'right'})
  await popup.getByRole('menuitem',{name:english.pinItem}).click()
  await dialogButton(popup,'favorites').click()
  await expect(record).toBeVisible()
  await dialogButton(popup,'pinnedItems').click()
  await expect(record).toBeVisible()

  for (const [locale,theme] of [['en-US','light'],['en-US','dark'],['ar-EG','light'],['ar-EG','dark']] as const) {
    await main.evaluate(prefs => window.takwed.updateSettings(prefs),{locale,theme})
    await expect(popup.locator('html')).toHaveAttribute('dir',locale === 'ar-EG' ? 'rtl' : 'ltr')
    await expect(popup.locator('html')).toHaveAttribute('data-theme',theme)
    const words = locale === 'ar-EG' ? ar.desktop : en.desktop
    await expect(popup.getByRole('button',{name:words.pinnedItems,exact:true})).toHaveAttribute('aria-pressed','true')
    await popup.screenshot({path:test.info().outputPath(`popup-${locale}-${theme}.png`),animations:'disabled'})
  }
  await app.evaluate(({BrowserWindow}) => {
    const popup = BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('view=popup'))
    popup?.setResizable(true)
    popup?.setSize(380,350)
  })
  await expect.poll(() => popup.evaluate(() => innerWidth)).toBe(380)
  await expect(popup.locator('.popup-footer')).toBeInViewport()
  await expect(popup.locator('.popup-records .record-list')).toBeInViewport()
  await popup.screenshot({path:test.info().outputPath('popup-ar-EG-small.png'),animations:'disabled'})
  await popup.keyboard.press('Escape')
  await expect.poll(() => app.evaluate(({BrowserWindow}) => {
    return BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('view=popup'))?.isVisible()
  })).toBe(false)
})

test('saves independently and confirms a single history deletion',async () => {
  const id = await insertHistory('QA snippet with <em data-fixture>literal markup</em>')
  const popup = await open()
  const row = popup.locator(`[id="${id}"]`)
  await expect(row).toBeVisible()
  await expect(row.locator('em')).toHaveCount(0)
  await row.getByRole('button',{name:english.details,exact:true}).click()
  await popup.getByRole('menuitem',{name:english.saveToLibrary,exact:true}).click()
  const sheet = popup.getByRole('dialog',{name:english.saveToLibrary})
  await sheet.getByRole('textbox',{name:english.title,exact:true}).fill('Audited independent copy')
  await sheet.getByRole('button',{name:english.save,exact:true}).click()
  await expect(sheet).toBeHidden()
  await row.getByRole('button',{name:english.details,exact:true}).click()
  await popup.getByRole('menuitem',{name:english.delete,exact:true}).click()
  const confirm = popup.getByRole('dialog',{name:english.delete,exact:true})
  await popup.keyboard.press('Escape')
  await expect(confirm).toBeHidden()
  await expect(row).toBeVisible()
  await row.getByRole('button',{name:english.details,exact:true}).click()
  await popup.getByRole('menuitem',{name:english.delete,exact:true}).click()
  await confirm.getByRole('button',{name:english.confirm,exact:true}).click()
  await expect(row).toHaveCount(0)
  await dialogButton(popup,'library').click()
  await expect(popup.getByText('Audited independent copy',{exact:true})).toBeVisible()
})

test('groups protected cards in both directions and retains the intended PIN action on failure',async () => {
  const titles = {login:'لوحة المشاريع · Studio',passwordOnly:'Hosting Console'}
  const credentials = await main.evaluate(async titles => {
    await window.takwed.vaultSetup({pin:'729341',confirmation:'729341'})
    await window.takwed.createCredential({title:titles.passwordOnly,username:'',password:'Another synthetic password'})
    await window.takwed.createCredential({title:titles.login,username:'Synthetic username',password:'QA private synthetic value'})
    const list = await window.takwed.credentials()
    await window.takwed.vaultLock()
    if (!list.ok) throw new Error(list.error.code)
    const login = list.data.find(item => item.title === titles.login)
    const passwordOnly = list.data.find(item => item.title === titles.passwordOnly)
    if (!login || !passwordOnly) throw new Error('Fixture credentials are unavailable')
    return {login:login.id,passwordOnly:passwordOnly.id}
  },titles)
  const popup = await open()
  await dialogButton(popup,'protectedItems').click()
  const loginCard = popup.getByRole('article',{name:titles.login})
  const passwordOnly = popup.getByRole('article',{name:titles.passwordOnly})
  const usernamePaste = loginCard.getByRole('group',{name:english.username,exact:true})
    .getByRole('button',{name:english.pasteUsername,exact:true})
  const passwordGroup = loginCard.getByRole('group',{name:english.password,exact:true})
  const passwordPaste = passwordGroup.getByRole('button',{name:english.pastePassword,exact:true})
  const passwordCopy = passwordGroup.getByRole('button',{name:english.copyPassword,exact:true})
  await expect(usernamePaste).toBeEnabled()
  const unavailable = passwordOnly.getByRole('button',{name:english.pasteUsername,exact:true})
  await expect(unavailable).toBeDisabled()
  await expect(unavailable).toHaveAttribute('title',english.missingUsername)
  const result = await popup.evaluate(async id => {
    const opening = await window.takwed.popupTarget()
    if (!opening.ok) throw new Error(opening.error.code)
    return Promise.all([
      window.takwed.popupCredentials(),
      window.takwed.usePopupCredential({id,mode:'paste',generation:opening.data.generation}),
      window.takwed.copyCredential({id,field:'password'}),
    ])
  },credentials.login)
  expect(result[0]).toEqual({ok:true,data:expect.arrayContaining([
    {id:credentials.login,title:titles.login,hasUsername:true},
    {id:credentials.passwordOnly,title:titles.passwordOnly,hasUsername:false},
  ])})
  if (result[0].ok) expect(result[0].data).toHaveLength(2)
  expect(result[1]).toMatchObject({ok:false,error:{code:'VAULT_LOCKED'}})
  expect(result[2]).toMatchObject({ok:false,error:{code:'FORBIDDEN'}})
  const emptyUsername = await popup.evaluate(async id => {
    const opening = await window.takwed.popupTarget()
    if (!opening.ok) throw new Error(opening.error.code)
    return window.takwed.usePopupCredential({id,field:'username',mode:'paste',generation:opening.data.generation})
  },credentials.passwordOnly)
  expect(emptyUsername).toMatchObject({ok:false,error:{code:'CLIPBOARD_UNSUPPORTED'}})
  await popup.getByRole('searchbox').fill('المشاريع')
  await expect(loginCard).toBeVisible()
  await expect(passwordOnly).toHaveCount(0)
  await popup.getByRole('searchbox').clear()
  await expect(passwordOnly).toBeVisible()
  await usernamePaste.focus()
  await popup.keyboard.press('Tab')
  await expect(passwordPaste).toBeFocused()
  await popup.keyboard.press('Tab')
  await expect(passwordCopy).toBeFocused()
  await passwordPaste.click()
  const pin = popup.getByRole('dialog',{name:english.unlock,exact:true})
  const field = pin.getByLabel(english.pin,{exact:true})
  await expect(field).toBeFocused()
  await field.fill('111111')
  await pin.getByRole('button',{name:english.unlock,exact:true}).click()
  await expect(pin.getByRole('alert')).toHaveText(en.errors.PIN_INVALID)
  await expect(field).toHaveValue('')
  await expect(pin.getByText(titles.login,{exact:true})).toBeVisible()
  await popup.screenshot({path:test.info().outputPath('popup-pin-failure.png'),animations:'disabled'})
  await popup.keyboard.press('Escape')
  await expect(pin).toBeHidden()
  await expect(passwordCopy).toBeVisible()
  await expect(popup.locator('body')).not.toContainText('Synthetic username')
  await expect(popup.locator('body')).not.toContainText('QA private synthetic value')
  await expect(popup.locator('.toast')).toBeHidden({timeout:10_000})

  for (const [locale,theme,width,height] of [
    ['en-US','light',506,568],['ar-EG','dark',506,568],
    ['ar-EG','light',380,350],['en-US','dark',330,430],['ar-EG','dark',330,430],
  ] as const) {
    await app.evaluate(({BrowserWindow},{width,height}) => {
      const window = BrowserWindow.getAllWindows().find(item => item.webContents.getURL().endsWith('view=popup'))
      window?.setResizable(true)
      window?.setSize(width,height)
    },{width,height})
    await main.evaluate(prefs => window.takwed.updateSettings(prefs),{locale,theme})
    const rtl = locale === 'ar-EG'
    const words = rtl ? ar.desktop : en.desktop
    await expect(popup.locator('html')).toHaveAttribute('dir',rtl ? 'rtl' : 'ltr')
    await expect(popup.locator('html')).toHaveAttribute('data-theme',theme)
    await expect.poll(() => popup.evaluate(() => innerWidth)).toBe(width)
    await loginCard.scrollIntoViewIfNeeded()
    const username = loginCard.getByRole('group',{name:words.username,exact:true})
    const password = loginCard.getByRole('group',{name:words.password,exact:true})
    const [userBox,passwordBox,titleBox] = await Promise.all([
      username.boundingBox(),password.boundingBox(),loginCard.getByRole('heading').boundingBox(),
    ])
    if (!userBox || !passwordBox || !titleBox) throw new Error('Protected card layout is missing')
    expect(titleBox.y+titleBox.height).toBeLessThan(userBox.y)
    expect(rtl ? userBox.x-(passwordBox.x+passwordBox.width) : passwordBox.x-(userBox.x+userBox.width))
      .toBeGreaterThanOrEqual(4)
    for (const name of [words.pasteUsername,words.pastePassword,words.copyPassword]) {
      await expect(loginCard.getByRole('button',{name,exact:true})).toBeInViewport({ratio:1})
    }
    const [cardBox,otherBox] = await Promise.all([loginCard.boundingBox(),passwordOnly.boundingBox()])
    if (!cardBox || !otherBox) throw new Error('Protected cards are missing')
    expect(Math.max(cardBox.y,otherBox.y)-Math.min(cardBox.y+cardBox.height,otherBox.y+otherBox.height))
      .toBeGreaterThanOrEqual(7)
    await expect.poll(() => popup.locator('.protected-list').evaluate(node => node.scrollWidth === node.clientWidth)).toBe(true)
    await popup.screenshot({path:test.info().outputPath(`popup-protected-${locale}-${theme}-${width}.png`),animations:'disabled'})
  }
})

test('loads a bounded thumbnail and full preview while recovering from missing image data',async () => {
  const fixture = await app.evaluate(async (_electron,profile) => {
    const require = process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Sqlite = require('better-sqlite3') as typeof import('better-sqlite3')
    const sharp = require('sharp') as typeof import('sharp')['default']
    const fs = process.getBuiltinModule('node:fs')!
    const db = new Sqlite(profile+'/data/profile.sqlite')
    const bytes = await sharp({create:{width:800,height:480,channels:3,background:'#158ac9'}}).png().toBuffer()
    const hash = process.getBuiltinModule('node:crypto')!.createHash('sha256').update(bytes).digest('hex')
    const missing = '0'.repeat(64)
    const folder = profile+'/data/blobs/sha256/'+hash.slice(0,2)
    fs.mkdirSync(folder,{recursive:true})
    fs.writeFileSync(folder+'/'+hash+'.png',bytes)
    const stamp = new Date().toISOString()
    try {
      const blob = db.prepare(`INSERT INTO blobs(hash,relative_path,mime_type,size_bytes,width,height,ref_count,created_at)
        VALUES (?,?,'image/png',?,800,480,1,?)`)
      const item = db.prepare(`INSERT INTO library_items(id,item_type,title,blob_hash,created_at,updated_at) VALUES (?,'image',?,?,?,?)`)
      const good = crypto.randomUUID()
      const bad = crypto.randomUUID()
      blob.run(hash,hash.slice(0,2)+'/'+hash+'.png',bytes.length,stamp)
      blob.run(missing,'00/'+missing+'.png',1,stamp)
      item.run(good,'QA image preview',hash,stamp,stamp)
      item.run(bad,'QA missing image',missing,stamp,stamp)
      return {good,bad}
    } finally {db.close()}
  },profile)
  const popup = await open()
  await dialogButton(popup,'library').click()
  const row = popup.locator(`[id="${fixture.good}"]`)
  await expect.poll(() => row.locator('img').evaluate((image:HTMLImageElement) => image.naturalWidth)).toBe(160)
  await row.getByRole('button',{name:english.details,exact:true}).click()
  const menu = popup.getByRole('menu')
  await expect(menu.getByRole('menuitem',{name:english.pastePlain})).toHaveCount(0)
  await menu.getByRole('menuitem',{name:english.details,exact:true}).click()
  const preview = popup.getByRole('dialog',{name:english.details,exact:true})
  await expect.poll(() => preview.locator('img').evaluate((image:HTMLImageElement) => image.naturalWidth)).toBe(800)
  await popup.screenshot({path:test.info().outputPath('popup-image-preview.png'),animations:'disabled'})
  await popup.keyboard.press('Escape')
  const missing = popup.locator(`[id="${fixture.bad}"]`)
  await expect(missing.locator('.record-icon')).toHaveAttribute('title',english.unavailable)
})

test('loads 10,000 summaries in bounded pages and measures Electron responsiveness',async () => {
  await app.evaluate((_electron,profile) => {
    const require = process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Sqlite = require('better-sqlite3') as typeof import('better-sqlite3')
    const db = new Sqlite(profile+'/data/profile.sqlite')
    const stamp = new Date().toISOString()
    try {
      const insert = db.prepare("INSERT INTO library_items(id,item_type,title,content_text,created_at,updated_at) VALUES (?,'text',?,?,?,?)")
      db.transaction(() => {
        for (let index=0;index<10_000;index++) {
          insert.run(crypto.randomUUID(),`QA book ${index}`,index===42 ? 'QuartzUnique42 بحث' : 'Synthetic test content',stamp,stamp)
        }
      })()
    } finally {db.close()}
  },profile)
  const cold = performance.now()
  const popup = await open()
  const coldMs = Math.round(performance.now()-cold)
  await dialogButton(popup,'library').click()
  await expect(popup.locator('.record')).toHaveCount(60)
  const input = popup.getByRole('searchbox')
  const search = performance.now()
  await input.fill('QuartzUnique42 بحث')
  await expect(popup.locator('.record').filter({hasText:'QA book 42'})).toHaveCount(1)
  const searchMs = Math.round(performance.now()-search)
  await dialogButton(popup,'clearSearch').click()
  await expect(popup.locator('.record')).toHaveCount(60)
  await dialogButton(popup,'next').click()
  await expect(popup.locator('.record')).toHaveCount(60)
  await expect(dialogButton(popup,'previous')).toBeEnabled()
  await popup.keyboard.press('Escape')
  await expect.poll(() => app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(
    window => window.webContents.getURL().endsWith('view=popup'))?.isVisible())).toBe(false)
  await app.evaluate(({BrowserWindow}) => {
    BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('view=popup'))?.setPosition(-9999,-9999)
  })
  const warm = performance.now()
  await dialogButton(main,'quickPaste').click()
  await expect(popup.getByRole('searchbox')).toBeFocused()
  await expect(popup.getByText(english.emptyHistory,{exact:true})).toBeVisible()
  const warmMs = Math.round(performance.now()-warm)
  const display = await app.evaluate(({screen}) => {
    const {scaleFactor,workArea} = screen.getPrimaryDisplay()
    return {scaleFactor,workArea}
  })
  const insideWorkArea = await app.evaluate(({BrowserWindow,screen}) => {
    const popup = BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('view=popup'))
    if (!popup) return false
    const view = popup.getBounds()
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    return view.x >= area.x && view.y >= area.y && view.x+view.width <= area.x+area.width && view.y+view.height <= area.y+area.height
  })
  expect(insideWorkArea).toBe(true)
  const measurement = {coldMs,searchMs,warmMs,rows:10000,display}
  const file = test.info().outputPath('popup-timings.json')
  await writeFile(file,JSON.stringify(measurement,null,2))
  await test.info().attach('Electron wall-clock sample',{path:file,contentType:'application/json'})
})

test('guarded Windows clipboard supports temporary edits, username paste and authorized password fallback',async () => {
  test.skip(!fixtureToken || !Number.isInteger(fixtureSequence),'Run with the guarded Quick Paste clipboard fixture.')
  const token = fixtureToken!
  const id = await insertHistory(token)
  await main.evaluate(async password => {
    await window.takwed.vaultSetup({pin:'923657',confirmation:'923657'})
    await window.takwed.createCredential({title:'QA protected clipboard item',username:password+' third',password})
    await window.takwed.vaultLock()
  },token)
  const popup = await open()
  const original = popup.locator(`[id="${id}"]`)
  await original.getByRole('button',{name:english.details,exact:true}).click()
  await popup.getByRole('menuitem',{name:english.quickEdit,exact:true}).click()
  const edit = popup.getByRole('dialog',{name:english.quickEdit,exact:true})
  expect(await app.evaluate(() => {
    const require = process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const bridge = require('./native/build/Release/takwed_native.node') as {sequence():number}
    return bridge.sequence()
  })).toBe(fixtureSequence)
  await edit.getByRole('textbox',{name:english.content,exact:true}).fill(token+' second')
  await edit.getByRole('button',{name:english.paste,exact:true}).click()
  await expect(popup.getByText(english.manualPaste,{exact:true})).toBeVisible()
  expect(await app.evaluate(async ({clipboard}, text) => await clipboard.readText() === text,token+' second')).toBe(true)
  expect(await popup.evaluate(async id => {
    const detail = await window.takwed.detail({scope:'history',id})
    return detail.ok ? detail.data.text : null
  },id)).toBe(token)
  await popup.screenshot({path:test.info().outputPath('popup-manual-fallback.png'),animations:'disabled'})
  await dialogButton(popup,'protectedItems').click()
  const actions = popup.getByRole('group',{name:'QA protected clipboard item',exact:true})
  const pin = popup.getByRole('dialog',{name:english.unlock,exact:true})
  await actions.getByRole('button',{name:english.pasteUsername,exact:true}).click()
  await expect.poll(() => app.evaluate(async ({clipboard}, text) => await clipboard.readText() === text,token+' third')).toBe(true)
  await expect(pin).toBeHidden()
  await expect(popup.locator('.protected-state')).toHaveText(english.locked)
  await actions.getByRole('button',{name:english.pastePassword,exact:true}).click()
  await pin.getByLabel(english.pin,{exact:true}).fill('923657')
  await pin.getByRole('button',{name:english.unlock,exact:true}).click()
  await expect(pin).toBeHidden()
  expect(await app.evaluate(async ({clipboard}, text) => await clipboard.readText() === text,token)).toBe(true)
  expect(await popup.evaluate(async () => {
    const history = await window.takwed.list({scope:'history',search:'',offset:0})
    return history.ok ? history.data.items.length : -1
  })).toBe(1)
})

test('guarded external target receives the Quick Paste hotkey and the selected value',async () => {
  test.setTimeout(70_000)
  test.skip(!fixtureToken || !Number.isInteger(fixtureSequence),'Run with the guarded Quick Paste clipboard fixture.')
  const token = fixtureToken!
  const protectedUsername = process.env.TAKWED_INTERACTIVE_PROTECTED === '1'
  const value = protectedUsername ? token+' third' : token
  const historyId = protectedUsername ? undefined : await insertHistory(token)
  if (protectedUsername) {
    const result = await main.evaluate(async username => {
      const setup = await window.takwed.vaultSetup({pin:'729341',confirmation:'729341'})
      if (!setup.ok) return setup
      const credential = await window.takwed.createCredential({title:'QA protected clipboard item',username,password:'Synthetic placeholder'})
      await window.takwed.vaultLock()
      return credential
    },value)
    expect(result).toMatchObject({ok:true})
  }
  const registration = await main.evaluate(() => window.takwed.updateSettings({pasteShortcut:'Ctrl+Alt+F11'}))
  expect(registration).toMatchObject({ok:true})
  expect(await app.evaluate(({globalShortcut}) => globalShortcut.isRegistered('Control+Alt+F11'))).toBe(true)
  await app.evaluate(({BrowserWindow}) => {
    BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('view=main'))?.hide()
  })
  const pending = app.waitForEvent('window',{timeout:55_000})
  const targetPath = process.env.TAKWED_INTERACTIVE_TARGET
  if (!targetPath) throw new Error('The interactive destination fixture is missing')
  const target = spawn(targetPath,[value],{stdio:['ignore','pipe','ignore']})
  let received = ''
  target.stdout.on('data',chunk => {received += chunk.toString('ascii')})
  try {
    // The desktop operator focuses the synthetic textbox and presses Ctrl+Alt+F11.
    const popup = await pending
    await expect(popup.getByRole('searchbox')).toBeFocused()
    expect(await app.evaluate(() => {
      const require = process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
      const bridge = require('./native/build/Release/takwed_native.node') as {sequence():number}
      return bridge.sequence()
    })).toBe(fixtureSequence)
    if (protectedUsername) {
      await dialogButton(popup,'protectedItems').click()
      await expect(popup.locator('.protected-state')).toHaveText(english.locked)
      await dialogButton(popup,'pasteUsername').click()
    } else {
      await expect(popup.locator(`[id="${historyId}"]`)).toBeVisible()
      await popup.getByRole('searchbox').press('Enter')
    }
    await expect.poll(() => received,{timeout:5500}).toContain('PASTED')
    expect(received).not.toContain('UNEXPECTED_TEXT')
  } finally {
    if (target.exitCode === null) target.kill()
  }
})
