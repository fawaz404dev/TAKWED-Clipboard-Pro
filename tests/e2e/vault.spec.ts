import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import en from '../../locales/desktop.en-US.json' with {type:'json'}
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}

const pin='402713', nextPin='5743'
const sample={title:'QA workspace',username:' engineer@example.test ',password:'  synthetic-مثال-'.repeat(23)+' tail '}
let app:ElectronApplication
let page:Page
let profile:string

async function launch() {
  app=await _electron.launch({args:['.','--takwed-test-profile','--user-data-dir='+profile]})
  page=await app.firstWindow()
}
test.beforeEach(async () => {
  profile=await mkdtemp(join(tmpdir(),'takwed-vault-qa-'))
  await launch()
  const onboarding=page.getByRole('dialog')
  await onboarding.getByRole('combobox').selectOption('en-US')
  await onboarding.getByRole('button',{name:en.desktop.startHere}).click()
  await expect(onboarding).toBeHidden()
  await page.evaluate(() => window.takwed.updateSettings({theme:'light',systemNotifications:false}))
})
test.afterEach(async () => {
  await app?.close()
  if (profile?.startsWith(join(tmpdir(),'takwed-vault-qa-'))) await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150})
})

function go(name:string) {
  return page.getByRole('navigation').first().getByRole('button',{name,exact:true}).click()
}
const button=(name:string) => page.getByRole('button',{name,exact:true})
const dialog=()=>page.getByRole('dialog')
const card=(name=sample.title)=>page.getByRole('article',{name,exact:true})
const saveDialog=()=>dialog().getByRole('button',{name:'Save',exact:true}).click()
const take=(file:string)=>page.screenshot({path:test.info().outputPath(file+'.png'),animations:'disabled',scale:'css'})

async function setup() {
  await go('Password Vault')
  await button('Set up PIN').click()
  await dialog().getByLabel('PIN',{exact:true}).fill(pin)
  await dialog().getByLabel('Confirm PIN',{exact:true}).fill(pin)
  await saveDialog()
  await expect(page.getByRole('heading',{name:'Vault unlocked',exact:true})).toBeVisible()
}

interface Fixture {
  offset:number;failWrite:boolean;clipboard:string;protectedFormats:boolean;
  revealed:boolean;hidden:boolean;nativeValueMatched:boolean
}
async function nativeFixture() {
  await app.evaluate(({clipboard,dialog},expected) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const bridge=require('./native/build/Release/takwed_native.node') as {
      sequence:()=>number;ownsClipboard:(sequence:number)=>boolean;showPasswordReveal?:()=>boolean
    }
    const state=globalThis as typeof globalThis & {vaultFixture:Fixture}
    const fixture:Fixture={offset:0,failWrite:false,clipboard:'',protectedFormats:false,revealed:false,hidden:false,nativeValueMatched:false}
    state.vaultFixture=fixture
    const now=Date.now.bind(Date)
    Date.now=()=>now()+fixture.offset
    bridge.sequence=()=>1234
    bridge.ownsClipboard=value=>value===1234
    bridge.showPasswordReveal=()=>false
    clipboard.readText=async () => fixture.clipboard
    clipboard.writeText=async value => {
      if (fixture.failWrite) throw new Error('Mock clipboard unavailable')
      fixture.clipboard=value
    }
    clipboard.write=async items => {
      if (fixture.failWrite) throw new Error('Mock clipboard unavailable')
      const item=items[0]!
      fixture.clipboard=await (await item.getType('text/plain')).text()
      fixture.protectedFormats=item.types.some(type=>type.includes('CanIncludeInClipboardHistory')) &&
        item.types.some(type=>type.includes('CanUploadToCloudClipboard'))
    }
    dialog.showMessageBox=async (windowOrOptions,options?) => {
      const details=(options ?? windowOrOptions) as Electron.MessageBoxOptions
      fixture.revealed=true
      fixture.hidden=false
      fixture.nativeValueMatched=details.detail===expected && details.buttons?.[0]==='Hide password'
      await new Promise<void>(resolve => {
        if (details.signal?.aborted) resolve()
        else details.signal!.addEventListener('abort',()=>resolve(),{once:true})
      })
      fixture.hidden=true
      return {response:0,checkboxChecked:false}
    }
  },sample.password)
}

test('manages credentials, verified copies, native reveal, lock, expiry and restart',async () => {
  test.setTimeout(80_000)
  await nativeFixture()
  await setup()
  await button('New credential').click()
  const form=dialog()
  await saveDialog()
  await expect(form.getByText('This field is required.',{exact:true})).toHaveCount(2)
  await take('vault-validation-en-light')
  await form.getByLabel('Title').fill(sample.title)
  await form.getByLabel('Username').fill(sample.username)
  const password=form.getByLabel('Password',{exact:true})
  const refused=await password.evaluate(field => {
    const data=new DataTransfer()
    data.setData('text/plain','test\nfixture')
    return !field.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
  })
  expect(refused).toBe(true)
  await expect(form.getByText(en.desktop.vaultPasswordLineBreak,{exact:true})).toBeVisible()
  await password.fill(sample.password)
  await form.getByRole('button',{name:'Show password in this form'}).click()
  await expect(password).toHaveAttribute('type','text')
  await form.getByRole('button',{name:'Hide password'}).click()
  await expect(password).toHaveAttribute('type','password')
  await saveDialog()
  await expect(form).toBeHidden()
  await expect(card()).toBeVisible()
  await expect(page.locator('body')).not.toContainText(sample.password)
  const before=await page.evaluate(()=>window.takwed.vaultState())
  expect(before.ok && before.data.expiresAt!==null).toBe(true)

  await card().getByRole('button',{name:'Copy username',exact:true}).click()
  expect(await app.evaluate((_electron,value) => {
    return (globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.clipboard===value
  },sample.username)).toBe(true)
  await app.evaluate(() => {(globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.failWrite=true})
  await card().getByRole('button',{name:'Copy password',exact:true}).click()
  await expect(page.locator('.toast-error')).toHaveText(en.errors.CLIPBOARD_UNAVAILABLE)
  await app.evaluate(() => {(globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.failWrite=false})
  await card().getByRole('button',{name:'Copy password',exact:true}).click()
  await expect.poll(() => app.evaluate((_electron,value) => {
    const fixture=(globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture
    return fixture.clipboard===value && fixture.protectedFormats
  },sample.password)).toBe(true)
  expect(await page.evaluate(()=>window.takwed.vaultState())).toEqual(before)

  await card().getByRole('button',{name:'Item details',exact:true}).click()
  await page.getByRole('menuitem',{name:'Edit',exact:true}).click()
  await expect(form.getByLabel('New password (optional)')).toHaveValue('')
  await form.getByLabel('Title').fill('QA renamed workspace')
  await saveDialog()
  await expect(card('QA renamed workspace')).toBeVisible()
  await expect(card()).toHaveCount(0)

  await button('Lock vault').click()
  await card('QA renamed workspace').getByRole('button',{name:'Reveal password',exact:true}).click()
  const field=form.getByLabel('PIN',{exact:true})
  await expect(field).toBeFocused()
  await field.fill('1111')
  await form.getByRole('button',{name:'Unlock',exact:true}).click()
  await expect(form.getByRole('alert')).toHaveText(en.errors.PIN_INVALID)
  await expect(field).toHaveValue('')
  await app.evaluate(() => {(globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.offset=1000})
  await field.fill(pin)
  await form.getByRole('button',{name:'Unlock',exact:true}).click()
  await expect(form).toBeHidden()
  await expect.poll(() => app.evaluate(() => (globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.nativeValueMatched)).toBe(true)
  await expect(page.locator('body')).not.toContainText(sample.password)
  await go('Library')
  await expect.poll(() => app.evaluate(() => (globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.hidden)).toBe(true)
  await go('Password Vault')
  await card('QA renamed workspace').getByRole('button',{name:'Reveal password',exact:true}).click()
  await expect.poll(() => app.evaluate(() => (globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.hidden)).toBe(false)
  await app.evaluate(() => {(globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.offset=30*60_000+2500})
  expect(await page.evaluate(()=>window.takwed.vaultState())).toMatchObject({ok:true,data:{expiresAt:null}})
  await expect.poll(() => app.evaluate(() => (globalThis as typeof globalThis & {vaultFixture:Fixture}).vaultFixture.hidden)).toBe(true)
  await expect(page.getByRole('heading',{name:'Vault locked',exact:true})).toBeVisible()
  await app.close()
  await launch()
  expect(await page.evaluate(()=>window.takwed.vaultState())).toMatchObject({ok:true,data:{expiresAt:null}})
  await go('Password Vault')
  await expect(card('QA renamed workspace')).toBeVisible()
})

test('changes PIN safely, deletes one credential and requires a typed reset',async () => {
  test.setTimeout(75_000)
  await setup()
  expect(await page.evaluate(async item => {
    const first=await window.takwed.createCredential(item)
    const second=await window.takwed.createCredential({...item,title:'QA other credential'})
    const note=await window.takwed.createItem({title:'QA independent note',value:'Synthetic',type:'text',category:null})
    return first.ok && second.ok && note.ok
  },sample)).toBe(true)
  await button('Lock vault').click()
  const cache=await app.evaluate((_electron,dbPath) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Sqlite=require('better-sqlite3') as typeof import('better-sqlite3')
    const lock=new Sqlite(dbPath)
    const state=globalThis as typeof globalThis & {vaultDbLock?:typeof lock}
    state.vaultDbLock=lock
    lock.exec('BEGIN IMMEDIATE')
    return true
  },join(profile,'data','profile.sqlite'))
  expect(cache).toBe(true)
  try {
    const result=await page.evaluate(({pin,nextPin})=>window.takwed.changePin({current:pin,next:nextPin,confirmation:nextPin}),{pin,nextPin})
    expect(result).toMatchObject({ok:false,error:{code:'DATABASE_LOCKED'}})
    expect(await page.evaluate(()=>window.takwed.vaultState())).toMatchObject({ok:true,data:{expiresAt:null}})
  } finally {
    await app.evaluate(() => {
      const state=globalThis as typeof globalThis & {vaultDbLock?:import('better-sqlite3').Database}
      state.vaultDbLock?.exec('ROLLBACK')
      state.vaultDbLock?.close()
      state.vaultDbLock=undefined
    })
  }
  await button('Change PIN').click()
  await dialog().getByLabel('Current PIN',{exact:true}).fill(pin)
  await dialog().getByLabel('New PIN',{exact:true}).fill(nextPin)
  await dialog().getByLabel('Confirm PIN',{exact:true}).fill('5753')
  await saveDialog()
  await expect(dialog().getByRole('alert')).toHaveText(en.desktop.vaultPinMismatch)
  await dialog().getByLabel('Confirm PIN',{exact:true}).fill(nextPin)
  await saveDialog()
  await expect(page.getByRole('heading',{name:'Vault locked'})).toBeVisible()
  await button('Unlock').click()
  await dialog().getByLabel('PIN',{exact:true}).fill(nextPin)
  await dialog().getByRole('button',{name:'Unlock',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Vault unlocked'})).toBeVisible()
  await card().getByRole('button',{name:'Item details',exact:true}).click()
  await page.getByRole('menuitem',{name:'Delete',exact:true}).click()
  await expect(dialog().getByText(sample.title,{exact:true})).toBeVisible()
  await dialog().getByRole('button',{name:'Confirm',exact:true}).click()
  await expect(card()).toHaveCount(0)
  await expect(card('QA other credential')).toBeVisible()

  await button('Reset vault').click()
  const confirm=dialog().getByRole('button',{name:'Confirm',exact:true})
  await expect(confirm).toBeDisabled()
  expect(await page.evaluate(()=>window.takwed.resetVault({confirmed:true,phrase:'WRONG' as never})))
    .toMatchObject({ok:false,error:{code:'VALIDATION_FAILED'}})
  await dialog().getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(card('QA other credential')).toBeVisible()
  await button('Reset vault').click()
  await dialog().getByLabel('Reset confirmation phrase').fill('RESET VAULT')
  await confirm.click()
  await expect(page.getByRole('heading',{name:'PIN setup required'})).toBeVisible()
  const result=await page.evaluate(async () => ({
    credentials:await window.takwed.credentials(),list:await window.takwed.list({scope:'library',search:'',offset:0}),
  }))
  expect(result.credentials).toEqual({ok:true,data:[]})
  expect(result.list).toMatchObject({ok:true,data:{items:[{title:'QA independent note'}]}})
})

test('renders vault and connected dialogs in both directions and themes',async () => {
  test.setTimeout(80_000)
  await go('Password Vault')
  await expect(page.getByRole('heading',{name:'No credentials stored'})).toBeVisible()
  await take('vault-empty-en-light')
  await setup()
  await page.evaluate(item => window.takwed.createCredential(item),sample)
  await expect(card()).toBeVisible()
  await take('vault-single-en-light')
  await page.evaluate(async item => {
    await window.takwed.createCredential({...item,title:'ملفات التصميم · Studio',username:'ns1.example.test'})
    await window.takwed.createCredential({...item,title:'Hosting console',username:''})
  },sample)
  for (const [locale,theme,width,height] of [
    ['en-US','light',1232,800],['ar-EG','dark',1232,800],
    ['en-US','dark',820,580],['ar-EG','light',820,580],
  ] as const) {
    await app.evaluate(({BrowserWindow},size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width,size.height),{width,height})
    await page.evaluate(prefs => window.takwed.updateSettings(prefs),{locale,theme})
    const words=locale==='ar-EG' ? ar.desktop : en.desktop
    await expect(page.locator('html')).toHaveAttribute('lang',locale)
    await expect(page.locator('html')).toHaveAttribute('data-theme',theme)
    await expect(page.locator('.vault-record')).toHaveCount(3)
    await expect.poll(()=>page.locator('.page').evaluate(node=>node.scrollWidth-node.clientWidth)).toBe(0)
    await take(`vault-${locale}-${theme}`)
    await button(words.newCredential).click()
    await expect(dialog().getByLabel(words.title).first()).toBeFocused()
    await take(`vault-add-${locale}-${theme}`)
    await dialog().getByRole('button',{name:words.cancel,exact:true}).click()
    await card().getByRole('button',{name:words.details,exact:true}).click()
    await page.getByRole('menuitem',{name:words.edit,exact:true}).click()
    await take(`vault-edit-${locale}-${theme}`)
    await dialog().getByRole('button',{name:words.cancel,exact:true}).click()
    await button(words.changePin).click()
    await take(`vault-change-pin-${locale}-${theme}`)
    await dialog().getByRole('button',{name:words.cancel,exact:true}).click()
    await card().getByRole('button',{name:words.details,exact:true}).click()
    await page.getByRole('menuitem',{name:words.delete,exact:true}).click()
    await expect(dialog().getByRole('button',{name:words.cancel,exact:true})).toBeFocused()
    await take(`vault-delete-${locale}-${theme}`)
    await dialog().getByRole('button',{name:words.cancel,exact:true}).click()
    await button(words.resetVault).click()
    await take(`vault-reset-${locale}-${theme}`)
    await dialog().getByRole('button',{name:words.cancel,exact:true}).click()
  }
  await button(ar.desktop.lockVault).click()
  await expect(page.getByRole('heading',{name:ar.desktop.locked,exact:true})).toBeVisible()
  await take('vault-locked-ar-light')
  await button(ar.desktop.unlock).click()
  await take('vault-unlock-ar-light')
  await page.evaluate(()=>window.takwed.updateSettings({locale:'en-US',theme:'dark'}))
  await expect(dialog().getByRole('heading',{name:'Unlock',exact:true})).toBeVisible()
  await take('vault-unlock-en-dark')
})

test('bounds credential rendering at 10, 100 and 500 entries',async () => {
  await setup()
  const results=[]
  for (const total of [10,100,500]) {
    await go('Overview')
    await app.evaluate((_electron,fixture) => {
      const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
      const Sqlite=require('better-sqlite3') as typeof import('better-sqlite3')
      const db=new Sqlite(fixture.profile+'/data/profile.sqlite')
      try {
        db.transaction(() => {
          db.prepare("DELETE FROM library_items WHERE item_type='credential'").run()
          const insert=db.prepare(`INSERT INTO library_items
            (id,item_type,title,username,password_ciphertext,password_nonce,password_key_version,created_at,updated_at)
            VALUES (?,'credential',?,?,?, ?,1,?,?)`)
          const stamp=new Date().toISOString()
          for (let index=0;index<fixture.total-1;index++) insert.run(crypto.randomUUID(),'QA account '+index,'qa@example.test',Buffer.alloc(32),Buffer.alloc(12),stamp,stamp)
        })()
      } finally {db.close()}
    },{profile,total})
    expect(await page.evaluate(item=>window.takwed.createCredential(item),sample)).toMatchObject({ok:true})
    const started=performance.now()
    await go('Password Vault')
    const cards=page.locator('.vault-record')
    await expect(cards).toHaveCount(Math.min(total,40))
    results.push({total,visible:await cards.count(),openMs:Math.round(performance.now()-started)})
    if (total>40) {
      await button('Show more credentials').click()
      await expect(cards).toHaveCount(80)
    }
  }
  const search=page.getByRole('searchbox',{name:en.desktop.vaultSearch})
  await search.fill('QA account 498')
  await expect(page.locator('.vault-record')).toHaveCount(1)
  expect(await page.evaluate(async () => {
    const list=await window.takwed.credentials()
    if (!list.ok) throw new Error(list.error.code)
    const entry=list.data.find(item=>item.title==='QA account 498')!
    return window.takwed.revealCredential({id:entry.id})
  })).toMatchObject({ok:false,error:{code:'CREDENTIAL_UNREADABLE'}})
  await writeFile(test.info().outputPath('vault-measurements.json'),JSON.stringify(results,null,2))
})

test('shows the redesigned Windows reveal dialog in both directions and closes it at its deadline',async () => {
  await setup()
  await app.evaluate(({dialog}) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    type Presentation = {rtl:boolean;dark:boolean;title:string;hide:string}
    type Show = (owner:Buffer,presentation:Presentation,closed:()=>void)=>boolean
    const bridge=require('./native/build/Release/takwed_native.node') as {showPasswordReveal:Show}
    const original=bridge.showPasswordReveal
    const presentations:Array<Presentation & {opened:boolean}>=[]
    Object.assign(globalThis,{nativePresentations:presentations})
    bridge.showPasswordReveal=(owner,{rtl,dark,title,hide,...other},closed) => {
      const opened=original(owner,{...other,rtl,dark,title,hide},closed)
      presentations.push({rtl,dark,title,hide,opened})
      return opened
    }
    dialog.showMessageBox=async () => { throw new Error('Unexpected reveal fallback') }
  })
  const id=await page.evaluate(async () => {
    const setup=await window.takwed.createCredential({title:'Native reveal fixture',username:'',
      password:'Synthetic native reveal test value'})
    if (!setup.ok) throw new Error(setup.error.code)
    const list=await window.takwed.credentials()
    if (!list.ok || !list.data[0]) throw new Error('Missing reveal fixture')
    return list.data[0].id
  })
  const light=page.evaluate(id=>window.takwed.revealCredential({id}),id)
  const presentations=()=>app.evaluate(() => (globalThis as typeof globalThis & {
    nativePresentations:unknown[]
  }).nativePresentations)
  await expect.poll(presentations).toEqual([
    {rtl:false,dark:false,title:en.desktop.revealPassword,hide:en.desktop.hidePassword,opened:true},
  ])
  await page.evaluate(()=>window.takwed.hideCredential())
  expect(await light).toEqual({ok:true})
  await page.evaluate(()=>window.takwed.updateSettings({locale:'ar-EG',theme:'dark'}))
  const result=await page.evaluate(async id => {
    const started=performance.now()
    const revealed=await window.takwed.revealCredential({id})
    return {ok:revealed.ok,elapsed:performance.now()-started}
  },id)
  expect(result.ok).toBe(true)
  expect(result.elapsed).toBeGreaterThanOrEqual(11_000)
  expect(result.elapsed).toBeLessThan(18_000)
  expect(await presentations()).toEqual([
    {rtl:false,dark:false,title:en.desktop.revealPassword,hide:en.desktop.hidePassword,opened:true},
    {rtl:true,dark:true,title:ar.desktop.revealPassword,hide:ar.desktop.hidePassword,opened:true},
  ])
  await expect(page.getByRole('heading',{name:ar.desktop.unlocked,exact:true})).toBeVisible()
})
