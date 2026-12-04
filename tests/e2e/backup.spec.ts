import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { access, mkdir, mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import sharp from 'sharp'

const passphrase='synthetic backup fixture passphrase'
const originalPin='628394'
const newPin='937164'
let app:ElectronApplication
let page:Page
let profile:string
let archive:string

test.beforeEach(async () => {
  profile=await mkdtemp(join(tmpdir(),'takwed-backup-test-'))
  archive=join(profile,'fixture.tkwbackup')
  app=await _electron.launch({args:['.','--takwed-test-profile','--user-data-dir='+profile]})
  page=await app.firstWindow()
  const onboarding=page.getByRole('dialog')
  await onboarding.getByRole('combobox').selectOption('en-US')
  await onboarding.getByRole('button',{name:'Start using TAKWED'}).click()
  await expect(onboarding).toBeHidden()
  await app.evaluate(({dialog},file) => {
    dialog.showSaveDialog=async () => ({canceled:false,filePath:file})
    dialog.showOpenDialog=async () => ({canceled:false,filePaths:[file]})
  },archive)
})
test.afterEach(async () => {
  await app?.close()
  if (profile?.startsWith(join(tmpdir(),'takwed-backup-test-'))) {
    await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150})
  }
})

const save=()=>page.evaluate(passphrase=>window.takwed.backupCreate({passphrase,confirmation:passphrase}),passphrase)
const inspect=()=>page.evaluate(passphrase=>window.takwed.backupInspect(passphrase),passphrase)
const setupVault=()=>page.evaluate(pin=>window.takwed.vaultSetup({pin,confirmation:pin}),originalPin)

async function holdDestinationPicker() {
  await app.evaluate(({dialog}) => {
    const state=globalThis as typeof globalThis & {finishBackup?:(file:string)=>void}
    dialog.showSaveDialog=()=>new Promise(resolve=>{
      state.finishBackup=filePath=>resolve({canceled:false,filePath})
    })
  })
  return {
    wait:()=>expect.poll(()=>app.evaluate(()=>typeof (globalThis as {finishBackup?:unknown}).finishBackup)).toBe('function'),
    choose:()=>app.evaluate((_electron,file) =>
      (globalThis as typeof globalThis & {finishBackup:(path:string)=>void}).finishBackup(file),archive),
  }
}

async function withDatabaseLock(check:()=>Promise<void>) {
  await app.evaluate((_electron,profile) => {
    const state=globalThis as typeof globalThis & {backupDb?:import('better-sqlite3').Database}
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const Database=require('better-sqlite3') as typeof import('better-sqlite3')
    const db=new Database(profile+'/data/profile.sqlite')
    db.exec('BEGIN IMMEDIATE')
    state.backupDb=db
  },profile)
  try { await check() } finally {
    await app.evaluate(() => {
      const state=globalThis as typeof globalThis & {backupDb?:import('better-sqlite3').Database}
      state.backupDb?.exec('ROLLBACK')
      state.backupDb?.close()
      delete state.backupDb
    })
  }
}

test('requires and accepts a new PIN when replacing from a backup of an empty configured vault',async () => {
  expect(await setupVault()).toMatchObject({ok:true})
  expect(await save()).toEqual({ok:true,data:{historyRecorded:true}})
  await page.getByRole('navigation').getByRole('button',{name:'Backup & Restore'}).click()
  await page.getByRole('button',{name:'Choose backup file'}).click()
  const form=page.getByRole('dialog')
  await form.getByLabel('Backup passphrase',{exact:true}).fill(passphrase)
  await form.getByRole('button',{name:'Choose backup file'}).click()
  const preview=page.getByRole('dialog',{name:'Backup contents'})
  await expect(preview).toBeVisible()
  const replace=preview.getByRole('button',{name:'Replace local workspace'})
  await expect(replace).toBeDisabled()
  await preview.getByLabel('New vault PIN, if required').fill(newPin)
  await replace.click()
  const confirmation=page.getByRole('dialog')
  await expect(confirmation.getByRole('button',{name:'Cancel',exact:true})).toBeFocused()
  await confirmation.getByRole('button',{name:'Confirm',exact:true}).click()
  await expect(page.getByText('Restored',{exact:true})).toBeVisible()
  expect(await page.evaluate(pin=>window.takwed.vaultUnlock(pin),newPin)).toMatchObject({ok:true})
  expect(await page.evaluate(()=>window.takwed.credentials())).toMatchObject({ok:true,data:[]})
})

test('does not publish a backup if the vault session changes while the destination picker is open',async () => {
  expect(await setupVault()).toMatchObject({ok:true})
  const picker=await holdDestinationPicker()
  const pending=save()
  void pending.catch(()=>undefined)
  await picker.wait()
  expect(await page.evaluate(async pin => {
    const removed=await window.takwed.resetVault({confirmed:true,phrase:'RESET VAULT'})
    if (!removed.ok) return removed
    return window.takwed.vaultSetup({pin,confirmation:pin})
  },newPin)).toMatchObject({ok:true})
  await picker.choose()
  expect(await pending).toMatchObject({ok:false,error:{code:'VAULT_LOCKED'}})
  await expect(access(archive)).rejects.toMatchObject({code:'ENOENT'})
})

test('honors Cancel while preparing a backup and publishes no file',async () => {
  const picker=await holdDestinationPicker()
  await page.getByRole('navigation').getByRole('button',{name:'Backup & Restore'}).click()
  await page.getByRole('button',{name:'Create encrypted backup'}).click()
  const form=page.getByRole('dialog')
  await form.getByLabel('Backup passphrase',{exact:true}).fill(passphrase)
  await form.getByLabel('Repeat passphrase').fill(passphrase)
  await form.getByRole('button',{name:'Save',exact:true}).click()
  await picker.wait()
  await form.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(form.getByRole('button',{name:'Working…',exact:true})).toBeDisabled()
  await picker.choose()
  await expect(form).toBeHidden()
  await expect(access(archive)).rejects.toMatchObject({code:'ENOENT'})
})

test('reports a verified backup as saved when the history write is locked',async () => {
  await page.clock.install()
  await page.getByRole('navigation').getByRole('button',{name:'Backup & Restore'}).click()
  await page.getByRole('button',{name:'Create encrypted backup'}).click()
  const form=page.getByRole('dialog')
  await form.getByLabel('Backup passphrase',{exact:true}).fill(passphrase)
  await form.getByLabel('Repeat passphrase').fill(passphrase)
  await withDatabaseLock(async () => {
    await form.getByRole('button',{name:'Save',exact:true}).click()
    await expect(form).toBeHidden()
    const notice=page.getByRole('status').filter({hasText:/could not be updated/})
    await expect(notice).toBeVisible()
    await notice.hover()
    await page.clock.fastForward(7_000)
    await expect(notice).toBeVisible()
    await notice.getByRole('button',{name:'Dismiss'}).focus()
    await page.getByRole('navigation').hover()
    await page.clock.fastForward(7_000)
    await expect(notice).toBeVisible()
    await notice.getByRole('button',{name:'Dismiss'}).press('Enter')
    await expect(notice).toBeHidden()
    await access(archive)
  })
  expect(await inspect()).toMatchObject({ok:true,data:{includesVault:false}})
  expect(await save()).toMatchObject({ok:false,error:{code:'SAVE_PATH_INVALID'}})
})

test('replaces the Quick Save folder only while its local directory is available',async () => {
  const folder=await mkdtemp(join(profile,'quick-save-'))
  await app.evaluate(({dialog},folder) => {
    const inspect=dialog.showOpenDialog
    dialog.showOpenDialog=async (windowOrOptions:Electron.BrowserWindow | Electron.OpenDialogOptions,
      options?:Electron.OpenDialogOptions) => options?.properties?.includes('openDirectory')
      ? {canceled:false,filePaths:[folder]} : options ? inspect(windowOrOptions as Electron.BrowserWindow,options)
        : inspect(windowOrOptions as Electron.OpenDialogOptions)
  },folder)
  expect(await page.evaluate(()=>window.takwed.chooseExportFolder())).toMatchObject({ok:true,data:true})
  expect(await save()).toMatchObject({ok:true})
  expect(await page.evaluate(()=>window.takwed.resetExportFolder())).toMatchObject({ok:true})
  async function replace() {
    const inspected=await inspect()
    if (!inspected.ok || !inspected.data?.includesExportFolder) throw new Error('Missing export folder in backup preview')
    expect(await page.evaluate(id=>window.takwed.backupRestore({id,mode:'replace'}),inspected.data.id)).toMatchObject({ok:true})
  }
  await replace()
  expect(await page.evaluate(()=>window.takwed.exportFolder())).toMatchObject({ok:true,data:folder})
  await rmdir(folder)
  await replace()
  expect(await page.evaluate(()=>window.takwed.exportFolder())).toMatchObject({ok:true,data:null})
})

test('removes a newly linked image after a restore transaction fails',async () => {
  const image=await sharp({create:{width:8,height:8,channels:3,background:'#198bda'}}).png().toBuffer()
  const hash=createHash('sha256').update(image).digest('hex')
  const folder=join(profile,'data','blobs','sha256',hash.slice(0,2))
  const blob=join(folder,hash+'.png')
  await mkdir(folder,{recursive:true})
  await writeFile(blob,image)
  const input={profile,hash,bytes:image.length,record:randomUUID()}
  async function fixture(remove:boolean) {
    await app.evaluate((_electron,{profile,hash,bytes,record,remove}) => {
      const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
      const Database=require('better-sqlite3') as typeof import('better-sqlite3')
      const db=new Database(profile+'/data/profile.sqlite')
      const date=new Date().toISOString()
      try {
        if (remove) {
          db.prepare('DELETE FROM library_items WHERE id=?').run(record)
          db.prepare('DELETE FROM blobs WHERE hash=?').run(hash)
        } else {
          db.prepare("INSERT INTO blobs(hash,relative_path,mime_type,size_bytes,width,height,ref_count,created_at) VALUES (?,?,'image/png',?,8,8,1,?)")
            .run(hash,hash.slice(0,2)+'/'+hash+'.png',bytes,date)
          db.prepare("INSERT INTO library_items(id,item_type,title,blob_hash,created_at,updated_at) VALUES (?,'image','Synthetic backup image',?,?,?)")
            .run(record,hash,date,date)
        }
      } finally {db.close()}
    },{...input,remove})
  }
  await fixture(false)
  expect(await save()).toMatchObject({ok:true})
  await fixture(true)
  await rm(blob)
  expect(await page.evaluate(()=>window.takwed.createItem({
    title:'Destination sentinel',value:'Synthetic fixture',type:'text',category:null,
  }))).toMatchObject({ok:true})
  const preview=await inspect()
  if (!preview.ok || !preview.data) throw new Error('Could not inspect synthetic backup')
  const id=preview.data.id
  await withDatabaseLock(async () => {
    expect(await page.evaluate(id=>window.takwed.backupRestore({id,mode:'replace'}),id))
      .toMatchObject({ok:false,error:{code:'RESTORE_FAILED'}})
    expect(await page.evaluate(()=>window.takwed.list({offset:0,scope:'library',search:''})))
      .toMatchObject({ok:true,data:{items:[{title:'Destination sentinel'}]}})
    await expect(access(blob)).rejects.toMatchObject({code:'ENOENT'})
  })
})
