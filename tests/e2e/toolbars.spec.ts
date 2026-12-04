import { _electron, expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import en from '../../locales/desktop.en-US.json' with {type:'json'}
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}

const childName='Zulu سجلات أسماء الخوادم لمشروعات البنية التحتية والعملاء ns1.example.test'
const childPath='Infrastructure / '+childName
const words=en.desktop
let app:ElectronApplication
let main:Page
let profile:string

test.beforeEach(async () => {
  profile=await mkdtemp(join(tmpdir(),'takwed-toolbar-'))
  app=await _electron.launch({args:['.','--takwed-test-profile','--user-data-dir='+profile]})
  main=await app.firstWindow()
  const onboarding=main.getByRole('dialog')
  await onboarding.getByRole('combobox').selectOption('en-US')
  await onboarding.getByRole('button',{name:words.startHere}).click()
  await expect(onboarding).toBeHidden()
  await main.evaluate(() => window.takwed.updateSettings({theme:'light',systemNotifications:false}))
})

test.afterEach(async () => {
  await app?.close()
  if (profile?.startsWith(join(tmpdir(),'takwed-toolbar-'))) await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150})
})

const go = (name:string) => main.getByRole('navigation').first().getByRole('button',{name,exact:true}).click()
const picker = (page:Page,name:string) => page.getByRole('combobox',{name,exact:true})
const press = (page:Page,name:string) => page.getByRole('button',{name,exact:true}).click()

async function seedLibrary(extra=0) {
  const seeded=await main.evaluate(async ({name,extra}) => {
    const parent=await window.takwed.createCategory({name:'Infrastructure',parent:null})
    if (!parent.ok) throw new Error(parent.error.code)
    for (let index=0;index<extra;index++) {
      const folder=await window.takwed.createCategory({name:'Archive '+String(index).padStart(2,'0'),parent:null})
      if (!folder.ok) throw new Error(folder.error.code)
    }
    const child=await window.takwed.createCategory({name,parent:parent.data})
    if (!child.ok) throw new Error(child.error.code)
    const created=await Promise.all([
      window.takwed.createItem({title:'Synthetic DNS note',value:'ns1.example.test',type:'text',category:child.data}),
      window.takwed.createItem({title:'Synthetic DNS link',value:'https://ns1.example.test/',type:'link',category:child.data}),
      window.takwed.createItem({title:'Outside folder',value:'ns1.example.test',type:'text',category:null}),
    ])
    return created.every(result => result.ok)
  },{name:childName,extra})
  expect(seeded).toBe(true)
}

async function seedHistory() {
  await app.evaluate((_electron,profile) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Sqlite=require('better-sqlite3') as typeof import('better-sqlite3')
    const db=new Sqlite(profile+'/data/profile.sqlite')
    try {
      const insert=db.prepare(`INSERT INTO clipboard_history
        (id,item_type,safe_preview,search_preview,search_text,content_text,fingerprint,first_copied_at,last_copied_at,expires_at,created_at)
        VALUES (?,'text',?,?,?,?,?,?,?,'2099-01-01',?)`)
      for (const [index,value] of ['Synthetic first','Synthetic last'].entries()) {
        const date='2026-10-0'+(index+1)+'T12:00:00.000Z'
        insert.run(crypto.randomUUID(),value,value,value,value,value,date,date,date)
      }
    } finally {db.close()}
  },profile)
}

async function assertInWindow(page:Page,element:Locator) {
  const bounds=await element.boundingBox()
  const viewport=await page.evaluate(() => ({width:innerWidth,height:innerHeight}))
  expect(bounds).not.toBeNull()
  if (!bounds) return
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.y).toBeGreaterThanOrEqual(0)
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(viewport.width+1)
  expect(bounds.y+bounds.height).toBeLessThanOrEqual(viewport.height+1)
}

test('sorts and combines filters, preserves route state and clears them independently',async () => {
  await seedHistory()
  await seedLibrary()
  await go(words.history)
  const sort=picker(main,words.sortOrder)
  await expect(main.locator('.record-title')).toHaveText(['Synthetic last','Synthetic first'])
  await sort.press('ArrowDown')
  const sortMenu=main.getByRole('listbox',{name:words.sortOrder})
  await expect(sortMenu).toBeVisible()
  await expect(sortMenu.getByRole('option',{name:words.newest,exact:true})).toHaveAttribute('aria-selected','true')
  await sort.press('End')
  await sort.press('Enter')
  await expect(main.locator('.record-title')).toHaveText(['Synthetic first','Synthetic last'])
  await expect(sort).toBeFocused()
  await expect(sortMenu).toBeHidden()
  await sort.click()
  await sort.press('Tab')
  await expect(sortMenu).toBeHidden()

  await go(words.library)
  const search=main.getByRole('searchbox',{name:words.searchLibrary})
  await search.fill('ns1')
  await search.fill('ns1.example.test')
  const category=picker(main,words.category)
  await category.click()
  await main.getByRole('option',{name:childPath,exact:true}).click()
  await expect(category).toHaveAttribute('title',childPath)
  await expect(main.locator('.record-title')).toHaveCount(2)
  const type=picker(main,words.itemType)
  await type.click()
  await main.getByRole('option',{name:words.link,exact:true}).click()
  await expect(main.locator('.record-title')).toHaveText(['Synthetic DNS link'])
  await search.fill('does-not-exist')
  await expect(main.getByRole('heading',{name:words.noResults})).toBeVisible()
  await main.locator('.page').screenshot({path:test.info().outputPath('library-empty-filter.png'),animations:'disabled',scale:'css'})
  await press(main,words.clearSearch)
  await expect(search).toHaveValue('')
  await expect(search).toBeFocused()
  await expect(main.locator('.record-title')).toHaveText(['Synthetic DNS link'])
  await search.fill('ns1.example.test')
  await main.evaluate(() => window.takwed.updateSettings({locale:'ar-EG',theme:'dark'}))
  await expect(picker(main,ar.desktop.category)).toHaveAttribute('title',childPath)
  await expect(main.getByRole('searchbox',{name:ar.desktop.searchLibrary})).toHaveValue('ns1.example.test')
  await expect(main.locator('.record-title')).toHaveText(['Synthetic DNS link'])
  await main.evaluate(() => window.takwed.updateSettings({locale:'en-US',theme:'light'}))
  await expect(search).toBeVisible()
  await go(words.favorites)
  await expect(main.getByRole('searchbox')).toHaveValue('')
  await go(words.history)
  await expect(main.locator('.record-title')).toHaveText(['Synthetic first','Synthetic last'])
  await go(words.library)
  await expect(search).toHaveValue('ns1.example.test')
  await expect(main.locator('.record-title')).toHaveText(['Synthetic DNS link'])
  await press(main,words.clearFilter)
  await expect(search).toHaveValue('ns1.example.test')
  await expect(search).toBeFocused()
  await expect(main.locator('.record-title')).toHaveCount(3)
})

test('renders responsive RTL and LTR toolbars, long menus and shared search in Electron',async () => {
  test.setTimeout(80_000)
  await seedLibrary(18)
  for (const [locale,theme,width,height] of [
    ['en-US','light',1232,800],['ar-EG','dark',1232,800],
    ['en-US','dark',1232,800],['ar-EG','light',1232,800],
    ['en-US','light',820,580],['ar-EG','dark',820,580],
    ['en-US','dark',820,580],['ar-EG','light',820,580],
  ] as const) {
    await app.evaluate(({BrowserWindow},{width,height}) => BrowserWindow.getAllWindows()[0]?.setSize(width,height),{width,height})
    await main.evaluate(prefs => window.takwed.updateSettings(prefs),{locale,theme})
    const rtl=locale === 'ar-EG'
    const text=rtl ? ar.desktop : en.desktop
    await expect(main.locator('html')).toHaveAttribute('dir',rtl ? 'rtl' : 'ltr')
    await expect(main.locator('html')).toHaveAttribute('data-theme',theme)
    for (const view of ['history','library'] as const) {
      await go(text[view])
      const bar=main.locator('.toolbar-grid')
      const field=bar.getByRole('searchbox')
      await expect(field).toHaveValue('')
      await expect.poll(() => field.evaluate(input => getComputedStyle(input).direction)).toBe(rtl ? 'rtl' : 'ltr')
      const layout=await bar.evaluate(element => {
        const search=element.querySelector<HTMLElement>('.toolbar-search')!
        const icon=search.querySelector<SVGElement>('svg')!
        const box=search.getBoundingClientRect()
        const filters=[...element.querySelectorAll('.toolbar-filter-trigger')].map(node => {
          const rect=node.getBoundingClientRect()
          return {y:rect.y,height:rect.height}
        })
        return {scroll:element.scrollWidth,client:element.clientWidth,height:box.height,y:box.y,
          filterY:filters[0]?.y,filterHeights:filters.map(rect => rect.height),
          iconOnRight:icon.getBoundingClientRect().left > box.left+box.width/2}
      })
      expect(layout.scroll).toBe(layout.client)
      expect(layout.iconOnRight).toBe(rtl)
      for (const control of layout.filterHeights) expect(Math.abs(control-layout.height)).toBeLessThan(1)
      if (width === 1232) expect(layout.filterY).toBe(layout.y)
      if (width === 820 && view === 'library') expect(layout.filterY).toBeGreaterThan(layout.y+layout.height)
      await main.locator('.page').screenshot({path:test.info().outputPath(`${view}-${locale}-${theme}-${width}.png`),animations:'disabled',scale:'css'})
    }
    const search=main.getByRole('searchbox',{name:text.searchLibrary})
    await search.fill('ns1.example.test')
    await expect.poll(() => search.evaluate(input => getComputedStyle(input).direction)).toBe('ltr')
    await press(main,text.clearSearch)
    const category=picker(main,text.category)
    await category.hover()
    if (rtl && theme === 'dark' && width === 1232) await main.screenshot({
      path:test.info().outputPath('search-focus-category-hover-ar-EG.png'),animations:'disabled',scale:'css',
    })
    await category.click()
    const options=main.getByRole('listbox',{name:text.category})
    await expect(options).toBeVisible()
    await assertInWindow(main,options)
    await category.press('End')
    await expect.poll(() => options.evaluate(menu => menu.scrollTop)).toBeGreaterThan(0)
    await category.press('z')
    await expect.poll(() => category.evaluate(button => {
      const option=document.getElementById(button.getAttribute('aria-activedescendant') ?? '')
      return option?.textContent
    })).toBe(childPath)
    await main.screenshot({path:test.info().outputPath(`category-menu-${locale}-${theme}-${width}.png`),animations:'disabled',scale:'css'})
    await category.press('Escape')
    await expect(options).toBeHidden()
    await expect(category).toBeFocused()
    await category.click()
    await search.click()
    await expect(options).toBeHidden()
    await category.click()
    await category.press('z')
    await category.press('Enter')
    await expect(category).toHaveAttribute('title',childPath)
    await expect(main.locator('.record-title')).toHaveCount(2)
    await main.screenshot({path:test.info().outputPath(`library-active-${locale}-${theme}-${width}.png`),animations:'disabled',scale:'css'})
    await press(main,text.clearFilter)
  }
  const text=ar.desktop
  await go(text.settings)
  await expect(main.locator('.settings-header .toolbar-search')).toBeVisible()
  await main.locator('.settings-header').screenshot({path:test.info().outputPath('settings-search.png'),animations:'disabled',scale:'css'})
  await main.keyboard.press('Control+k')
  const palette=main.getByRole('dialog',{name:text.globalSearch})
  await expect(palette.getByRole('searchbox')).toBeFocused()
  await palette.screenshot({path:test.info().outputPath('workspace-search.png'),animations:'disabled',scale:'css'})
  await main.keyboard.press('Escape')
  for (const view of ['favorites','recycle','uploads','backups'] as const) {
    await go(text[view])
    await expect(main.locator('.page h1')).toHaveText(text[view])
    await main.locator('.page').screenshot({path:test.info().outputPath(`${view}-ar-EG.png`),animations:'disabled',scale:'css'})
  }
  const ready=app.waitForEvent('window')
  await main.locator('.topbar').getByRole('button',{name:text.quickPaste,exact:true}).click()
  const popup=await ready
  await expect(popup.getByRole('searchbox')).toBeFocused()
  await app.evaluate(({BrowserWindow}) => {
    const popup=BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('view=popup'))
    popup?.setResizable(true)
    popup?.setSize(380,350)
  })
  await press(popup,text.library)
  const category=picker(popup,text.category)
  await category.click()
  const options=popup.getByRole('listbox',{name:text.category})
  await expect(options).toBeVisible()
  await assertInWindow(popup,options)
  await popup.screenshot({path:test.info().outputPath('popup-library-menu-ar-EG.png'),animations:'disabled',scale:'css'})
  await category.press('Escape')
  await expect(options).toBeHidden()
  await expect(popup.getByRole('searchbox')).toBeVisible()
  await press(popup,text.protectedItems)
  await expect(popup.getByRole('searchbox',{name:text.searchProtected})).toBeFocused()
  await popup.screenshot({path:test.info().outputPath('popup-protected-search-ar-EG.png'),animations:'disabled',scale:'css'})
})
