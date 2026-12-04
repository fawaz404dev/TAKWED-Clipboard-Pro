import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import en from '../../locales/desktop.en-US.json' with {type:'json'}
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}

const routes = {
  overview:'overview',history:'clipboard-history',library:'library',favorites:'favorites',vault:'password-vault',
  recycle:'recycle-bin',backups:'backup-center',uploads:'upload-history',storage:'storage',settings:'settings',
  diagnostics:'diagnostics',notifications:'notifications',help:'help',about:'about-product',
} as const
const settings = ['appearance','windows','clipboard','retention','shortcuts','capture','export','sharing','system']
const sources = ['history','library','favorites','pinnedItems','protectedItems'] as const

test('captures the public GitHub gallery with an isolated demo workspace',async () => {
  test.skip(process.env.TAKWED_CAPTURE_GALLERY !== '1','Opt in to regenerating the checked-in gallery.')
  test.setTimeout(180_000)
  const profile = await mkdtemp(join(tmpdir(),'takwed-public-gallery-'))
  const output = join(process.cwd(),'docs','screenshots')
  let app:ElectronApplication | undefined
  try {
    await mkdir(output,{recursive:true})
    app = await _electron.launch({args:['.','--takwed-test-profile','--user-data-dir='+profile]})
    const main = await app.firstWindow()
    const shot = async (page:Page,name:string) => {
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      const image = await page.screenshot({animations:'disabled',caret:'hide',scale:'css'})
      await sharp(image).webp({quality:90}).toFile(join(output,name+'.webp'))
      return image
    }
    const go = async (route:keyof typeof routes,words=en.desktop) => {
      await main.getByRole('navigation',{name:words.navigation,exact:true})
        .getByRole('button',{name:words[route],exact:true}).click()
      await expect(main.locator('.page:visible').getByRole('heading',{level:1})).toBeVisible()
    }
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0]?.setSize(1280,860))
    const onboarding = main.getByRole('dialog',{name:en.desktop.onboardingTitle})
    await onboarding.getByRole('combobox').selectOption('en-US')
    await expect(onboarding.getByRole('button',{name:en.desktop.startHere})).toBeVisible()
    await main.evaluate(() => window.takwed.updateSettings({theme:'dark',reducedMotion:true,paused:true}))
    await expect(main.locator('html')).toHaveAttribute('data-theme','dark')
    await shot(main,'onboarding')
    await onboarding.getByRole('checkbox').uncheck()
    await onboarding.getByRole('button',{name:en.desktop.startHere}).click()
    await expect(onboarding).toBeHidden()

    await app.evaluate(({app,dialog}) => {
      const require = process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
      const Database = require('better-sqlite3') as typeof import('better-sqlite3')
      const {randomUUID} = process.getBuiltinModule('node:crypto')!
      const {join} = process.getBuiltinModule('node:path')!
      const file = join(app.getPath('userData'),'TAKWED-demo-workspace.tkwbackup')
      dialog.showSaveDialog = async () => ({canceled:false,filePath:file})
      dialog.showOpenDialog = async () => ({canceled:false,filePaths:[file]})
      const db = new Database(join(app.getPath('userData'),'data','profile.sqlite'))
      try {
        const history = db.prepare(`INSERT INTO clipboard_history
          (id,item_type,title,safe_preview,search_preview,search_text,search_url,content_text,url,fingerprint,source_app_name,
            first_copied_at,last_copied_at,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        const examples = [
          ['text','Release review','Release review\nConfirm the export preset, check keyboard navigation, and prepare release notes.','notepad.exe'],
          ['link','Component reference','https://example.org/design/components','msedge.exe'],
          ['text','Design handoff','Use the compact layout for small windows. Include empty, loading, and error states.','code.exe'],
          ['text','Arabic QA sample','مراجعة تجربة الحافظة باللغتين العربية والإنجليزية','notepad.exe'],
          ['link','Project resources','https://example.org/design/resources','msedge.exe'],
          ['text','Support reply','Thanks for the report. Which Windows build are you running?','notepad.exe'],
        ] as const
        for (const [index,[type,title,content,source]] of examples.entries()) {
          const id = randomUUID()
          const time = new Date(Date.now() - (index+1)*90_000).toISOString()
          const url = type === 'link' ? content : null
          history.run(id,type,title,content,content,content,url,content,url,id,source,time,time,
            new Date(Date.now()+7*86_400_000).toISOString(),time)
        }
        db.prepare(`INSERT INTO upload_history (id,provider,remote_id,page_url,image_url,mime_type,size_bytes,
          uploaded_at,status,created_at) VALUES (?,'basepic','demo-export',?,?,'image/png',384512,?,'active',?)`)
          .run(randomUUID(),'https://example.org/demo-export','https://example.org/demo-export.png',new Date().toISOString(),new Date().toISOString())
      } finally { db.close() }
    })
    await main.evaluate(async () => {
      function data<T>(result:{ok:true;data:T}|{ok:false;error:{code:string}}) {
        if (!result.ok) throw Error(result.error.code)
        return result.data
      }
      const api = window.takwed
      const design = data(await api.createCategory({name:'Design Studio',parent:null}))
      const product = data(await api.createCategory({name:'Release Planning',parent:null}))
      const support = data(await api.createCategory({name:'Support Replies',parent:null}))
      const subcategory = data(await api.createCategory({name:'Design Tokens',parent:design}))
      for (const [title,value,type,category] of [
        ['Design handoff checklist','Check responsive spacing, contrast, and keyboard focus before approval.','text',design],
        ['Color tokens','surface: #0B1728\naccent: #46A3FF\npositive: #47D7A5','code',subcategory],
        ['Component documentation','https://example.org/design/components','link',design],
        ['Release announcement','The new build is ready for review. See the changelog for details.','text',product],
        ['First response template','Thanks for reaching out. Please include your app version and Windows build.','text',support],
        ['Public demo account','gallery-user@example.org','username',support],
      ] as const) {
        const id = data(await api.createItem({title,value,type,category}))
        if (category === design || category === support) data(await api.flagItem({id,flag:'favorite',value:true}))
        if (category === design) data(await api.flagItem({id,flag:'pinned',value:true}))
      }
      const deleted = data(await api.createItem({title:'Archived handoff draft',value:'A replaced draft for the demo workspace.',type:'text',category:product}))
      data(await api.trash({type:'library_item',ids:[deleted],confirmed:true}))
      const pin = '572684'
      data(await api.vaultSetup({pin,confirmation:pin}))
      data(await api.createCredential({title:'Design Portal',username:'design-demo@example.org',password:'Local gallery placeholder'}))
      data(await api.createCredential({title:'Documentation Preview',username:'docs-demo@example.org',password:'Another gallery placeholder'}))
      data(await api.createCredential({title:'QA Workspace',username:'qa-demo@example.org',password:'Test environment placeholder'}))
      const passphrase = 'isolated screenshot fixture only'
      data(await api.backupCreate({passphrase,confirmation:passphrase}))
    })
    let captureFrame:Buffer | undefined
    for (const [route,name] of Object.entries(routes) as [keyof typeof routes,string][]) {
      await go(route)
      if (route === 'history') await expect(main.getByText('Release review',{exact:true}).first()).toBeVisible()
      if (route === 'library') await expect(main.getByText('Design handoff checklist',{exact:true})).toBeVisible()
      if (route === 'vault') await expect(main.getByText('Design Portal',{exact:true})).toBeVisible()
      if (route === 'about') await expect(main.locator('.about-hero img')).toBeVisible()
      if (route === 'settings') {
        const tabs = main.getByRole('navigation',{name:en.desktop.settingsCategories}).locator('.settings-nav-item')
        await expect(tabs).toHaveCount(settings.length)
        for (const [index,section] of settings.entries()) {
          await tabs.nth(index).click()
          await expect(main.locator('.settings-section:visible h2')).toBeVisible()
          await shot(main,'settings-'+section)
        }
      } else {
        const frame = await shot(main,name)
        if (route === 'library') captureFrame = frame
      }
      if (route === 'about') {
        const developer = main.locator('.about-developer')
        await developer.evaluate(element => element.scrollIntoView({block:'start'}))
        await expect(developer.locator('img').first()).toBeVisible()
        await shot(main,'about-developer')
        await developer.locator('.about-founder').evaluate(element => element.scrollIntoView({block:'center'}))
        await shot(main,'about-founder')
        await main.getByRole('button',{name:en.desktop.licenses,exact:true}).click()
        const licenses = main.getByRole('dialog').getByText('GPL-3.0-only',{exact:true})
        await expect(licenses).toBeVisible()
        await licenses.press('Enter')
        await shot(main,'licenses')
        await main.keyboard.press('Escape')
      }
    }

    await go('vault')
    await main.getByRole('button',{name:en.desktop.newCredential,exact:true}).click()
    await expect(main.getByRole('dialog',{name:en.desktop.newCredential})).toBeVisible()
    await shot(main,'credential-editor')
    await main.keyboard.press('Escape')
    await main.evaluate(() => window.takwed.vaultLock())
    await main.getByRole('button',{name:en.desktop.unlock,exact:true}).click()
    await expect(main.getByRole('dialog')).toBeVisible()
    await shot(main,'vault-unlock')
    await main.keyboard.press('Escape')

    await go('backups')
    await main.getByRole('button',{name:en.desktop.backupCreate,exact:true}).click()
    await expect(main.getByRole('dialog',{name:en.desktop.backupCreate})).toBeVisible()
    await shot(main,'backup-create')
    await main.keyboard.press('Escape')
    await main.getByRole('button',{name:en.desktop.backupFile,exact:true}).click()
    const openBackup = main.getByRole('dialog',{name:en.desktop.backupRestore})
    await openBackup.locator('input[name=passphrase]').fill('isolated screenshot fixture only')
    await openBackup.locator('button[type=submit]').click()
    const restore = main.getByRole('dialog')
    await expect(restore.getByRole('button',{name:en.desktop.merge,exact:true})).toBeVisible()
    await shot(main,'backup-restore-preview')
    await main.keyboard.press('Escape')

    await go('history')
    await main.keyboard.press('Control+k')
    const search = main.getByRole('dialog').getByRole('searchbox')
    await search.fill('design')
    await expect(main.getByRole('dialog').getByText('Design Studio',{exact:true}).first()).toBeVisible()
    await shot(main,'workspace-search')
    await main.keyboard.press('Escape')

    const popupOpening = app.waitForEvent('window')
    await main.evaluate(() => window.takwed.show('popup'))
    const popup = await popupOpening
    await expect(popup.locator('.popup-sources')).toBeVisible()
    for (const source of sources) {
      await popup.locator('.popup-sources').getByRole('button',{name:en.desktop[source],exact:true}).click()
      const cards = popup.locator(source === 'protectedItems' ? '.protected-card' : 'article.record')
      await expect(cards.first()).toBeVisible()
      await shot(popup,'quick-paste-'+source.replace('Items','').toLowerCase())
    }
    await popup.evaluate(() => window.takwed.windowAction('close'))

    expect(captureFrame).toBeTruthy()
    await app.evaluate(({app,screen,desktopCapturer,nativeImage},fixture) => {
      const display = screen.getPrimaryDisplay()
      const require = process.getBuiltinModule('node:module')!.createRequire(app.getAppPath()+'/package.json')
      const addon = require(app.getAppPath()+'/native/build/Release/takwed_native.node') as {captureDisplay?:unknown}
      addon.captureDisplay = undefined
      screen.getAllDisplays = () => [display]
      const image = nativeImage.createFromBuffer(Buffer.from(fixture,'base64'))
      screen.dipToScreenRect = (_window,rect) => ({...rect,...image.getSize()})
      desktopCapturer.getSources = async () => [{id:'screen:gallery',name:'Gallery',display_id:String(display.id),
        thumbnail:image,appIcon:nativeImage.createEmpty()}]
    },captureFrame!.toString('base64'))
    const start = app.waitForEvent('window')
    expect(await main.evaluate(() => window.takwed.startCapture())).toMatchObject({ok:true})
    const overlay = await start
    await expect(overlay.locator('.capture-background')).toBeVisible()
    const region = await overlay.evaluate(() => ({width:innerWidth,height:innerHeight}))
    await overlay.mouse.move(region.width*.19,region.height*.14)
    await overlay.mouse.down()
    await overlay.mouse.move(region.width*.90,region.height*.82,{steps:8})
    await expect(overlay.locator('.capture-dimensions')).toBeVisible()
    await shot(overlay,'capture-selection')
    const editorOpening = app.waitForEvent('window')
    await overlay.mouse.up()
    const editor = await editorOpening
    await expect(editor.getByRole('button',{name:'Save As',exact:true})).toBeEnabled()
    const canvas = await editor.locator('canvas.upper-canvas').boundingBox()
    expect(canvas).toBeTruthy()
    const {x,y,width,height} = canvas!
    await editor.locator('.editor-tools').getByRole('button',{name:'Rectangle',exact:true}).click()
    await editor.mouse.move(x+width*.06,y+height*.20)
    await editor.mouse.down()
    await editor.mouse.move(x+width*.84,y+height*.33,{steps:8})
    await editor.mouse.up()
    await expect(editor.getByRole('heading',{name:'Rectangle',exact:true})).toBeVisible()
    await shot(editor,'screenshot-editor')
    await editor.evaluate(() => window.takwed.windowAction('close')).catch(error => { if (!editor.isClosed()) throw error })

    await main.evaluate(() => window.takwed.updateSettings({locale:'ar-EG',theme:'light'}))
    await expect(main.locator('html')).toHaveAttribute('dir','rtl')
    await expect(main.locator('html')).toHaveAttribute('data-theme','light')
    await go('library',ar.desktop)
    await expect(main.getByText('Design handoff checklist',{exact:true})).toBeVisible()
    await shot(main,'arabic-light-library')
  } finally {
    await app?.close()
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200})
  }
})
