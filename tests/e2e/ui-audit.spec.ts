import { expect, test, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import en from '../../locales/desktop.en-US.json' with {type:'json'}
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}

const navigation = ['overview','history','library','favorites','vault','recycle','backups','uploads',
  'settings','storage','diagnostics','notifications','help','about'] as const
let app:ElectronApplication
let main:Page
let profile:string

test.beforeEach(async () => {
  profile=await mkdtemp(join(tmpdir(),'takwed-ui-audit-'))
  app=await _electron.launch({args:['.','--takwed-test-profile','--user-data-dir='+profile]})
  main=await app.firstWindow()
  const onboarding=main.getByRole('dialog',{name:en.desktop.onboardingTitle})
  await onboarding.getByRole('combobox').selectOption('en-US')
  await onboarding.getByRole('button',{name:en.desktop.startHere}).click()
  await expect(onboarding).toBeHidden()
})

test.afterEach(async () => {
  await app?.close()
  if (profile?.startsWith(join(tmpdir(),'takwed-ui-audit-'))) await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150})
})

test('keeps record menus inside the window and returns keyboard focus in both directions',async () => {
  expect(await main.evaluate(async () => {
    const results=[]
    for (let index=1;index<=60;index++) results.push(await window.takwed.createItem({
      title:`QA row ${index}`,type:'text',value:`Synthetic value ${index}`,category:null,
    }))
    return results.every(result => result.ok)
  })).toBe(true)
  await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0]?.setSize(820,580))
  for (const locale of ['en-US','ar-EG'] as const) {
    const text=locale==='en-US' ? en.desktop : ar.desktop
    await main.evaluate(locale => window.takwed.updateSettings({locale,theme:locale==='en-US'?'light':'dark'}),locale)
    await expect(main.locator('html')).toHaveAttribute('lang',locale)
    await page('library',locale).click()
    await expect(main.locator('.record')).toHaveCount(60)
    await expect(main.getByRole('button',{name:text.next,exact:true})).toHaveCount(0)
    const row=main.locator('.record').filter({has:main.getByText('QA row 1',{exact:true})})
    const trigger=row.getByRole('button',{name:text.details,exact:true})
    await trigger.scrollIntoViewIfNeeded()
    await trigger.focus()
    await main.keyboard.press('ArrowDown')
    const menu=main.getByRole('menu',{name:text.details,exact:true})
    await expect(menu.getByRole('menuitem',{name:text.details,exact:true})).toBeFocused()
    const bounds=await menu.boundingBox()
    const viewport=await main.evaluate(() => ({width:innerWidth,height:innerHeight}))
    expect(bounds).toBeTruthy()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.y).toBeGreaterThanOrEqual(0)
    expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(viewport.width)
    expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(viewport.height)
    await main.screenshot({path:test.info().outputPath(`${locale}-record-menu.png`),animations:'disabled'})
    await main.keyboard.press('End')
    await expect(menu.getByRole('menuitem',{name:text.delete,exact:true})).toBeFocused()
    await main.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
    await row.click({button:'right'})
    await expect(menu).toBeVisible()
    await menu.getByRole('menuitem',{name:text.details,exact:true}).click()
    const detail=main.getByRole('dialog',{name:text.details,exact:true})
    await expect(detail.getByRole('textbox',{name:text.content,exact:true})).toHaveValue('Synthetic value 1')
    await main.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }
  expect(await main.evaluate(() => window.takwed.createItem({title:'QA extra row',type:'text',value:'Extra synthetic content',category:null}))).toMatchObject({ok:true})
  await main.getByRole('button',{name:ar.desktop.next,exact:true}).click()
  await expect(main.locator('.record')).toHaveCount(1)
  await expect(main.getByRole('button',{name:ar.desktop.next,exact:true})).toBeDisabled()
})

test('keeps the destructive confirmation open during SQLite contention and allows retry',async () => {
  expect(await main.evaluate(() => window.takwed.createItem({title:'QA recoverable fixture',type:'text',value:'Synthetic content',category:null}))).toMatchObject({ok:true})
  await page('library').click()
  await main.locator('.record').getByRole('checkbox').check()
  await main.getByRole('button',{name:en.desktop.delete,exact:true}).click()
  const dialog=main.getByRole('dialog',{name:en.desktop.delete,exact:true})
  const executable=await app.evaluate(() => process.execPath)
  const lock=spawn(executable,['-e',`
    const database = new (require('better-sqlite3'))(process.argv[1]);
    database.exec('BEGIN IMMEDIATE');
    console.log('locked');
    process.stdin.resume();
    process.stdin.once('end', () => {database.exec('ROLLBACK');database.close()});
  `,join(profile,'data','profile.sqlite')],{
    cwd:process.cwd(),env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,stdio:['pipe','pipe','pipe'],
  })
  const finished=once(lock,'exit')
  try {
    expect(await Promise.race([once(lock.stdout,'data').then(([chunk]) => String(chunk).trim()),finished])).toBe('locked')
    await dialog.getByRole('button',{name:en.desktop.confirm,exact:true}).click()
    await expect(dialog.getByRole('alert')).toHaveText(en.errors.DATABASE_LOCKED)
    await expect(main.locator('.record')).toHaveCount(1)
  } finally {
    lock.stdin.end()
    await finished
  }
  await dialog.getByRole('button',{name:en.desktop.confirm,exact:true}).click()
  await expect(dialog).toBeHidden()
  await expect(main.locator('.record')).toHaveCount(0)
  await page('recycle').click()
  await expect(main.getByText('QA recoverable fixture',{exact:true})).toBeVisible()
})

test('preserves complete long content on title edits and keeps category moves attached to the right IDs',async () => {
  const fixture=await app.evaluate((_electron,profileName) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Sqlite=require('better-sqlite3') as typeof import('better-sqlite3')
    const db=new Sqlite(profileName+'/data/profile.sqlite')
    const id=crypto.randomUUID()
    const stamp=new Date().toISOString()
    try {
      db.prepare(`INSERT INTO library_items (id,item_type,title,content_text,created_at,updated_at)
        VALUES (?,'text','Long test record',?,?,?)`).run(id,'a'.repeat(70_000)+'-end',stamp,stamp)
    } finally {db.close()}
    return id
  },profile)
  await page('library').click()
  const record=main.locator('.record').filter({has:main.getByText('Long test record',{exact:true})})
  await record.getByRole('button',{name:en.desktop.details,exact:true}).click()
  await main.getByRole('menuitem',{name:en.desktop.edit,exact:true}).click()
  const edit=main.getByRole('dialog',{name:en.desktop.edit,exact:true})
  await expect(edit.getByText(en.desktop.recordExcerpt,{exact:true})).toBeVisible()
  await edit.getByLabel(en.desktop.title,{exact:true}).fill('Renamed long item')
  await edit.getByRole('button',{name:en.desktop.save,exact:true}).click()
  await expect(edit).toBeHidden()
  const length=await app.evaluate((_electron,options) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Sqlite=require('better-sqlite3') as typeof import('better-sqlite3')
    const db=new Sqlite(options.profile+'/data/profile.sqlite',{readonly:true})
    try {return db.prepare('SELECT length(content_text) AS length, substr(content_text,-4) AS tail FROM library_items WHERE id=?').get(options.fixture)}
    finally {db.close()}
  },{profile,fixture})
  expect(length).toEqual({length:70_004,tail:'-end'})

  const folders=await main.evaluate(async () => {
    const root=await window.takwed.createCategory({name:'QA root',parent:null})
    if (!root.ok) throw new Error(root.error.code)
    const child=await window.takwed.createCategory({name:'QA child',parent:root.data})
    const peer=await window.takwed.createCategory({name:'QA root / independent',parent:null})
    if (!child.ok || !peer.ok) throw new Error('Cannot seed categories')
    return {root:root.data,child:child.data,peer:peer.data}
  })
  await main.getByRole('combobox',{name:en.desktop.category,exact:true}).click()
  await main.getByRole('option',{name:'QA root',exact:true}).click()
  await main.getByRole('button',{name:en.desktop.editCategory,exact:true}).click()
  const category=main.getByRole('dialog',{name:en.desktop.editCategory,exact:true})
  const parent=category.getByRole('combobox',{name:en.desktop.parentCategory,exact:true})
  await expect(parent).toHaveValue('')
  const destinations=await parent.locator('option').evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))
  expect(destinations).toContain(folders.peer)
  expect(destinations).not.toContain(folders.child)
  await category.getByLabel(en.desktop.categoryName,{exact:true}).fill('QA root renamed')
  await category.getByRole('button',{name:en.desktop.save,exact:true}).click()
  await expect(category).toBeHidden()
  const updated=await main.evaluate(() => window.takwed.categories())
  expect(updated.ok && updated.data.find(row => row.id===folders.root)).toMatchObject({name:'QA root renamed',parentId:null})
})

test('preserves popup selection across refresh and keeps category and palette keyboard workflows coherent',async () => {
  const folder=await main.evaluate(async () => {
    const category=await window.takwed.createCategory({name:'QA keyboard folder',parent:null})
    if (!category.ok) throw new Error(category.error.code)
    for (const name of ['QA first value','QA second value']) {
      const result=await window.takwed.createItem({title:name,type:'text',value:'Synthetic content',category:category.data})
      if (!result.ok) throw new Error(result.error.code)
    }
    return category.data
  })
  await main.keyboard.press('Control+k')
  const palette=main.getByRole('dialog',{name:en.desktop.globalSearch})
  const field=palette.getByRole('searchbox')
  await expect(field).toBeFocused()
  await field.fill('QA keyboard')
  await expect(palette.getByRole('button',{name:'QA keyboard folder'})).toBeVisible()
  await field.press('ArrowDown')
  await expect(palette.getByRole('button',{name:'QA keyboard folder'})).toBeFocused()
  await main.keyboard.press('Enter')
  await expect(palette).toBeHidden()
  await expect(main.getByRole('combobox',{name:en.desktop.category,exact:true})).toHaveAttribute('title','QA keyboard folder')

  const launch=app.waitForEvent('window')
  await main.getByRole('button',{name:en.desktop.quickPaste,exact:true}).click()
  const popup=await launch
  await expect(popup.getByRole('searchbox')).toBeFocused()
  await popup.getByRole('button',{name:en.desktop.library,exact:true}).click()
  const find=popup.getByRole('searchbox')
  await expect(find).toBeFocused()
  await expect(popup.locator('.record')).toHaveCount(2)
  await find.press('ArrowDown')
  const selected=popup.locator('.record.current')
  const id=await selected.getAttribute('id')
  expect(id).toBeTruthy()
  await main.evaluate(folder => window.takwed.createItem({title:'QA new row',type:'text',value:'Synthetic third result',category:folder}),folder)
  await expect(popup.locator('.record')).toHaveCount(3)
  await expect(selected).toHaveAttribute('id',id!)
  await main.evaluate(() => window.takwed.updateSettings({locale:'ar-EG',theme:'dark'}))
  await expect(popup.locator('html')).toHaveAttribute('dir','rtl')
  await expect(popup.locator('html')).toHaveAttribute('data-theme','dark')
  await expect(selected).toHaveAttribute('id',id!)
  await popup.screenshot({path:test.info().outputPath('ar-dark-quick-paste.png'),animations:'disabled'})
  const trigger=selected.getByRole('button',{name:ar.desktop.details,exact:true})
  await trigger.click()
  await expect(popup.getByRole('menu')).toBeVisible()
  await popup.keyboard.press('Escape')
  await expect(popup.getByRole('menu')).toBeHidden()
  await expect(trigger).toBeFocused()
  expect(await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(window => window.webContents.getURL().includes('view=popup'))?.isVisible())).toBe(true)
  await popup.keyboard.press('Escape')
  await expect.poll(() => app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(window => window.webContents.getURL().includes('view=popup'))?.isVisible())).toBe(false)
})

test('opens local licenses and distinguishes a failed update check from a newer release',async () => {
  await app.evaluate(() => {
    const state=globalThis as typeof globalThis & {updateFixture?:number}
    const fetchReal=globalThis.fetch
    state.updateFixture=404
    globalThis.fetch=async (resource,options) => {
      if (String(resource)!=='https://api.github.com/repos/fawaz404dev/TAKWED-Clipboard-Pro/releases/latest') return fetchReal(resource,options)
      return new Response(JSON.stringify({tag_name:'v999.0.0'}),{status:state.updateFixture})
    }
  })
  await page('about').click()
  const license=main.getByRole('button',{name:en.desktop.licenses,exact:true})
  await license.click()
  const dialog=main.getByRole('dialog',{name:en.desktop.licenses,exact:true})
  await dialog.getByText('GPL-3.0-only',{exact:true}).click()
  await expect(dialog.locator('details[open] pre')).toBeVisible()
  await expect(dialog.locator('details[open] pre')).toHaveAttribute('dir','ltr')
  await main.screenshot({path:test.info().outputPath('en-light-license-dialog.png'),animations:'disabled'})
  await main.keyboard.press('Escape')
  await expect(license).toBeFocused()

  const check=main.getByRole('button',{name:en.desktop.checkUpdates,exact:true})
  await check.click()
  await expect(main.getByRole('status').filter({hasText:en.desktop.noRelease})).toBeVisible()
  await app.evaluate(() => { (globalThis as typeof globalThis & {updateFixture?:number}).updateFixture=503 })
  await check.click()
  await expect(main.locator('.page').getByRole('alert')).toHaveText(en.errors.UPDATE_CHECK_FAILED)
  await expect(main.getByText(en.desktop.noRelease,{exact:true})).toBeHidden()
  await app.evaluate(() => { (globalThis as typeof globalThis & {updateFixture?:number}).updateFixture=200 })
  await check.click()
  await expect(main.getByRole('status').filter({hasText:'999.0.0'})).toBeVisible()
  await expect(main.getByRole('button',{name:en.desktop.githubReleases,exact:true})).toBeEnabled()
})

test('presents the About product before the developer and opens only approved company links',async () => {
  await app.evaluate(({shell}) => {
    const state=globalThis as typeof globalThis & {aboutLinks?:string[]}
    state.aboutLinks=[]
    shell.openExternal=async url => {state.aboutLinks?.push(url)}
  })
  for (const [locale,theme,width,height] of [
    ['en-US','light',1232,800],['ar-EG','dark',1232,800],['en-US','dark',820,580],['ar-EG','light',820,580],
  ] as const) {
    const labels=locale==='en-US' ? en.desktop : ar.desktop
    await main.evaluate(prefs => window.takwed.updateSettings(prefs),{locale,theme,reducedMotion:true})
    await expect(main.locator('html')).toHaveAttribute('lang',locale)
    await expect(main.locator('html')).toHaveAttribute('data-theme',theme)
    await app.evaluate(({BrowserWindow},size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width,size.height),{width,height})
    await page('about',locale).click()
    const about=main.locator('.about-page')
    const hero=about.locator('.about-hero')
    const developer=about.getByRole('region',{name:labels.aboutDeveloper})
    await expect(hero.getByRole('heading',{level:1})).toHaveText('TAKWED Clipboard Pro')
    await expect.poll(()=>hero.locator('img').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(1448)
    await expect(about.locator('.about-version')).toHaveAttribute('dir','ltr')
    const positions=await about.evaluate(element => {
      const product=element.querySelector('.about-hero')!
      const developer=element.querySelector('.about-developer')!
      const page=element.closest('.page')!
      return {productFirst:product.getBoundingClientRect().y < developer.getBoundingClientRect().y,
        horizontalOverflow:page.scrollWidth-page.clientWidth}
    })
    expect(positions.productFirst).toBe(true)
    expect(positions.horizontalOverflow).toBeLessThanOrEqual(1)
    await main.screenshot({path:test.info().outputPath(`about-${locale}-${theme}-product.png`),animations:'disabled'})

    const explore=hero.getByRole('button',{name:labels.aboutExplore})
    await explore.focus()
    await main.keyboard.press('Enter')
    await expect(about.getByRole('heading',{name:labels.aboutFeatures})).toBeFocused()
    await expect(about.locator('.about-feature')).toHaveCount(4)

    const team=developer.getByRole('img',{name:labels.aboutTeamPhoto})
    await developer.getByRole('heading',{level:2}).evaluate(heading => heading.scrollIntoView({block:'start',behavior:'instant'}))
    await expect.poll(()=>team.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(1672)
    await expect.poll(()=>developer.getByRole('img',{name:labels.aboutCompanyName,exact:true})
      .evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(2754)
    await expect(developer.getByRole('heading',{name:labels.aboutFounderName})).toBeVisible()
    const founder=developer.locator('.about-founder').getByRole('img',{name:labels.aboutFounderName,exact:true})
    await expect.poll(()=>founder.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(1048)
    await developer.evaluate(async section=>{
      await Promise.all([...section.querySelectorAll('img')].map(img=>img.decode()))
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
    })
    await main.screenshot({path:test.info().outputPath(`about-${locale}-${theme}-developer.png`),animations:'disabled'})
    if (theme==='dark' && locale==='ar-EG') {
      await developer.getByRole('button',{name:labels.aboutMeetTeam}).click()
      await developer.getByRole('button',{name:labels.aboutWhatsApp}).click()
    }
    await about.getByRole('button',{name:labels.aboutOpenHistory,exact:true}).click()
    await expect(page('history',locale)).toHaveAttribute('aria-current','page')
  }
  expect(await app.evaluate(()=> (globalThis as {aboutLinks?:string[]}).aboutLinks))
    .toEqual(['https://takwed.net/team','https://wa.me/201111933193'])
})

function page(name:keyof typeof en.desktop, locale:'en-US'|'ar-EG'='en-US') {
  const labels=locale==='en-US' ? en.desktop : ar.desktop
  return main.getByRole('navigation',{name:labels.navigation,exact:true}).getByRole('button',{name:labels[name],exact:true})
}

test('keeps the redesigned sidebar keyboard accessible, scrollable and mirrored in every layout',async () => {
  const sidebar=main.locator('.sidebar')
  const nav=sidebar.locator('nav')
  const status=sidebar.locator('.sidebar-status')
  for (const [locale,theme,width,height] of [
    ['en-US','light',1232,800],['ar-EG','dark',1232,800],['en-US','dark',820,580],['ar-EG','light',820,580],
  ] as const) {
    const labels=locale==='en-US' ? en.desktop : ar.desktop
    await main.evaluate(prefs=>window.takwed.updateSettings(prefs),{locale,theme,reducedMotion:true,paused:false})
    await expect(main.locator('html')).toHaveAttribute('dir',locale==='ar-EG'?'rtl':'ltr')
    await expect(main.locator('html')).toHaveAttribute('data-theme',theme)
    await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0]?.setSize(size.width,size.height),{width,height})
    const overview=page('overview',locale)
    await overview.click()
    await expect(nav.getByRole('button')).toHaveCount(14)
    await expect(nav.getByRole('group',{name:labels.sidebarApp})).toBeVisible()
    await expect(sidebar.getByRole('button',{name:labels.sidebarQuickPaste})).toBeVisible()
    const position=await sidebar.boundingBox()
    const workspace=await main.locator('.workspace-main').boundingBox()
    if (!position || !workspace) throw new Error('Missing workspace layout')
    expect(position.x>workspace.x).toBe(locale==='ar-EG')
    await expect(overview).toHaveAttribute('aria-current','page')
    const collapse=sidebar.getByRole('button',{name:labels.sidebarCollapse})
    if (width===1232) {
      await collapse.focus()
      await main.keyboard.press('Enter')
      const expand=sidebar.getByRole('button',{name:labels.sidebarExpand})
      await expect(expand).toBeFocused()
      await expect(expand).toHaveAttribute('aria-expanded','false')
      await expect(overview.locator('.sidebar-nav-label')).toBeHidden()
      await main.keyboard.press('Enter')
      await expect(overview.locator('.sidebar-nav-label')).toBeVisible()
    } else {
      await expect(collapse).toBeHidden()
      await expect(overview.locator('.sidebar-nav-label')).toBeHidden()
    }
    await overview.focus()
    await main.keyboard.press('ArrowDown')
    const history=page('history',locale)
    await expect(history).toBeFocused()
    await expect(overview).toHaveAttribute('aria-current','page')
    await main.keyboard.press('Enter')
    await expect(history).toHaveAttribute('aria-current','page')
    await main.keyboard.press('End')
    await expect(page('about',locale)).toBeFocused()
    await main.keyboard.press('Home')
    await expect(overview).toBeFocused()
    await main.keyboard.press('Enter')

    if (width===820) {
      const anchor=await nav.boundingBox()
      const footer=await status.boundingBox()
      if (!anchor || !footer) throw new Error('Missing scroll layout')
      await main.mouse.move(anchor.x+anchor.width/2,anchor.y+anchor.height/2)
      await main.mouse.wheel(0,360)
      await expect.poll(()=>nav.evaluate(element=>element.scrollTop)).toBeGreaterThan(0)
      expect((await status.boundingBox())?.y).toBe(footer.y)
      await nav.evaluate(element=>element.scrollTop=0)
    }
    await main.screenshot({path:test.info().outputPath(`sidebar-${locale}-${theme}.png`),animations:'disabled'})
  }
  const open=app.waitForEvent('window')
  await sidebar.getByRole('button',{name:ar.desktop.sidebarQuickPaste}).click()
  const popup=await open
  await expect(popup.getByRole('searchbox')).toBeFocused()
  await popup.keyboard.press('Escape')
  await expect.poll(()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()
    .find(window=>window.webContents.getURL().endsWith('view=popup'))?.isVisible())).toBe(false)
  await main.evaluate(()=>window.takwed.updateSettings({paused:true}))
  await expect(status).toHaveAttribute('data-online','false')
})

test('keeps populated upload metadata readable at both workspace widths',async () => {
  await app.evaluate((_electron,{profile,id}) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Database=require('better-sqlite3') as typeof import('better-sqlite3')
    const db=new Database(profile+'/data/profile.sqlite')
    try {
      const stamp=new Date().toISOString()
      db.prepare(`INSERT INTO upload_history(id,provider,remote_id,page_url,image_url,mime_type,size_bytes,
        uploaded_at,status,created_at) VALUES (?,'basepic','style01',?,?,'image/png',128,?,'active',?)`)
        .run(id,'https://basepic.com/'+'layoutfixture'.repeat(5),'https://basepic.com/style01.png',stamp,stamp)
    } finally {db.close()}
  },{profile,id:randomUUID()})
  for (const [locale,theme] of [['en-US','light'],['ar-EG','dark']] as const) {
    const words=locale==='ar-EG' ? ar.desktop : en.desktop
    await main.evaluate(input=>window.takwed.updateSettings(input),{locale,theme,reducedMotion:true})
    await expect(main.locator('html')).toHaveAttribute('lang',locale)
    await page('uploads',locale).click()
    const card=main.locator('.upload-row')
    for (const width of [820,1232]) {
      const compact=width===820
      await app.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0]?.setSize(width,640),width)
      await expect.poll(()=>card.evaluate(element=>{
        const metadata=element.querySelector('.data-copy')!.getBoundingClientRect()
        const actions=element.querySelector('.actions')!.getBoundingClientRect()
        return {
          readable:metadata.width>220,
          stacked:actions.top>=metadata.bottom,
          contained:element.scrollWidth-element.clientWidth<=1,
        }
      })).toEqual({readable:true,stacked:compact,contained:true})
      const heading=main.locator('.page-heading:visible')
      const actions=await heading.getByRole('button').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().top))
      expect(actions).toHaveLength(2)
      expect(actions[0]).toBeCloseTo(actions[1]!)
      for (const name of [words.copyLink,words.directLink,words.openLink,words.deleteRemote,words.forget]) {
        await expect(card.getByRole('button',{name,exact:true})).toBeVisible()
      }
      await main.screenshot({path:test.info().outputPath(`uploads-${locale}-${width}.png`),animations:'disabled'})
    }
  }
})

test('shows keyboard search focus in forced colors and keeps long dialog headers visible',async () => {
  await main.evaluate(()=>window.takwed.updateSettings({reducedMotion:true}))
  await main.emulateMedia({forcedColors:'active'})
  await main.keyboard.press('Control+k')
  const dialog=main.getByRole('dialog')
  await expect(dialog.getByRole('searchbox')).toBeFocused()
  await expect(dialog.locator('.toolbar-search')).toHaveCSS('outline-style','solid')
  await expect.poll(()=>dialog.locator('.toolbar-search').evaluate(search=>parseFloat(getComputedStyle(search).outlineWidth)))
    .toBeGreaterThanOrEqual(1.5)
  await main.screenshot({path:test.info().outputPath('forced-colors-search.png'),animations:'disabled'})
  await main.keyboard.press('Escape')
  await main.emulateMedia({forcedColors:'none'})
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.setSize(820,580))
  for (const [locale,theme] of [['en-US','light'],['ar-EG','dark']] as const) {
    const words=locale==='ar-EG' ? ar.desktop : en.desktop
    await main.evaluate(input=>window.takwed.updateSettings(input),{locale,theme})
    await expect(main.locator('html')).toHaveAttribute('lang',locale)
    await page('about',locale).click()
    const trigger=main.getByRole('button',{name:words.licenses,exact:true})
    await trigger.click()
    const license=dialog.getByText('GPL-3.0-only',{exact:true})
    await expect(license).toBeVisible()
    await license.press('Enter')
    await expect(license.locator('..')).toHaveAttribute('open','')
    const close=dialog.getByRole('button',{name:words.close,exact:true})
    const top=(await close.boundingBox())!.y
    const offset=await dialog.locator('.modal-body').evaluate(body=>{body.scrollTop=body.scrollHeight;return body.scrollTop})
    expect(offset).toBeGreaterThan(0)
    expect((await close.boundingBox())!.y).toBeCloseTo(top)
    await main.screenshot({path:test.info().outputPath(`licenses-${locale}.png`),animations:'disabled'})
    await close.click()
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  }
})

test('renders the workspace routes in four locale and theme combinations',async () => {
  test.setTimeout(150_000)
  const errors:string[]=[]
  main.on('pageerror',error => errors.push(error.message))
  const created=await main.evaluate(async () => {
    const category=await window.takwed.createCategory({name:'QA workspace / مساحة الاختبار',parent:null})
    if (!category.ok) return false
    const item=await window.takwed.createItem({title:'QA clipboard sample',type:'text',value:'Synthetic content only',category:category.data})
    return item.ok
  })
  expect(created).toBe(true)
  const measurements=[]
  const controls:Record<string,string>={}
  const themes=['light','dark'] as const
  const locales=['en-US','ar-EG'] as const
  const sizes=[{width:820,height:580},{width:1232,height:800}]
  const frames=locales.flatMap(locale=>themes.flatMap(theme=>sizes.map(size=>({locale,theme,...size}))))
  for (const {locale,theme,width,height} of frames) {
    const frame=`${locale}-${theme}-${width}`
    expect(await main.evaluate(input => window.takwed.updateSettings(input),{locale,theme,reducedMotion:true})).toMatchObject({ok:true})
    await expect(main.locator('html')).toHaveAttribute('lang',locale)
    await expect(main.locator('html')).toHaveAttribute('data-theme',theme)
    await app.evaluate(({BrowserWindow},size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width,size.height),{width,height})
    for (const route of navigation) {
      const start=performance.now()
      await page(route,locale).click()
      const surface=main.locator('.page:visible')
      await expect(surface.getByRole('heading',{level:1})).toBeVisible()
      const elapsedMs=Math.round(performance.now()-start)
      const clip=await surface.evaluate(element => element.scrollWidth-element.clientWidth)
      measurements.push({route,locale,theme,width,height,elapsedMs,horizontalOverflow:clip})
      if (!process.env.TAKWED_UI_BASELINE) expect(clip,`${route} ${locale} ${theme}`).toBeLessThanOrEqual(1)
      await main.screenshot({path:test.info().outputPath(`${frame}-${route}.png`),animations:'disabled'})
      controls[`${frame}/${route}`]=await surface.ariaSnapshot()
      if (route === 'settings') {
        const words=locale === 'ar-EG' ? ar.desktop : en.desktop
        const settingsNav=main.getByRole('navigation',{name:words.settingsCategories})
        const sections=settingsNav.locator('.settings-nav-item')
        await expect(sections).toHaveCount(9)
        for (let index=0;index<await sections.count();index++) {
          const tab=sections.nth(index)
          await tab.click()
          const section=main.locator('.settings-section:visible')
          await expect(section.getByRole('heading',{level:2})).toBeVisible()
          const label=await section.getByRole('heading',{level:2}).innerText()
          const overflow=await section.evaluate(element=>element.scrollWidth-element.clientWidth)
          if (!process.env.TAKWED_UI_BASELINE) expect(overflow,`${locale} ${theme} ${label}`).toBeLessThanOrEqual(1)
          controls[`${frame}/settings/${label}`]=await section.ariaSnapshot()
          await main.screenshot({
            path:test.info().outputPath(`${frame}-settings-${index+1}.png`),animations:'disabled',
          })
        }
        const reset=settingsNav.getByRole('button',{name:words.restoreDefaults,exact:true})
        await reset.click()
        const confirmation=main.getByRole('dialog',{name:words.restoreDefaults,exact:true})
        await expect(confirmation).toBeVisible()
        controls[`${frame}/settings/reset`]=await confirmation.ariaSnapshot()
        await main.screenshot({
          path:test.info().outputPath(`${frame}-settings-reset.png`),animations:'disabled',
        })
        await confirmation.getByRole('button',{name:words.cancel,exact:true}).click()
        await expect(confirmation).toBeHidden()
        await expect(reset).toBeFocused()
      }
    }
  }
  await writeFile(test.info().outputPath('workspace-matrix.json'),JSON.stringify({measurements,errors},null,2))
  await writeFile(test.info().outputPath('workspace-controls.json'),JSON.stringify(controls,null,2))
  expect(errors).toEqual([])
})
