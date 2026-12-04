import { _electron, expect, test, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ar from '../../locales/desktop.ar-EG.json' with {type:'json'}
import en from '../../locales/desktop.en-US.json' with {type:'json'}

const family = 'thmanyah sans'
const weights = ['light','regular','medium','bold','black']
const hasLocalFaces = weights.every(weight => existsSync(join('assets','fonts','thmanyah-sans','thmanyah-sans-'+weight+'.otf')))

async function expectInterfaceFamily(page:Page) {
  const overrides = await page.evaluate(family => [...document.querySelectorAll(
    'button,input,textarea,select,option,label,strong,p,h1,h2,h3,kbd,pre,samp,code,bdi,small,summary',
  )].filter(element => getComputedStyle(element).fontFamily.split(',')[0]?.replaceAll('"','').trim() !== family)
    .map(element => element.tagName),family)
  expect(overrides).toEqual([])
}

test('uses thmanyah sans in both locales across workspace views, quick paste and capture editor',async () => {
  const profile = await mkdtemp(join(tmpdir(),'takwed-typography-'))
  const client = await _electron.launch({args:['.','--takwed-test-profile','--user-data-dir='+profile]})
  try {
    const page = await client.firstWindow()
    const onboarding = page.getByRole('dialog')
    await onboarding.getByRole('combobox').selectOption('en-US')
    await expectInterfaceFamily(page)
    await onboarding.getByRole('button',{name:en.desktop.startHere}).click()
    await expect(onboarding).toBeHidden()
    for (const [locale,labels,dir] of [['en-US',en.desktop,'ltr'],['ar-EG',ar.desktop,'rtl']] as const) {
      await page.evaluate(locale=>window.takwed.updateSettings({locale,systemNotifications:false}),locale)
      await expect(page.locator('html')).toHaveAttribute('dir',dir)
      const nav = page.getByRole('navigation').first()
      for (const name of [labels.history,labels.library,labels.vault,labels.settings,labels.about]) {
        await nav.getByRole('button',{name,exact:true}).click()
        await expectInterfaceFamily(page)
      }
    }
    if (hasLocalFaces) {
      const loaded = await page.evaluate(async family => Promise.all([300,400,500,700,900].map(async weight => {
        const faces = await document.fonts.load(weight+' 16px "'+family+'"','واجهة TAKWED 123')
        return faces.some(face => face.status === 'loaded' && face.weight === String(weight))
      })),family)
      expect(loaded).toEqual([true,true,true,true,true])
    }

    await page.evaluate(()=>window.takwed.updateSettings({locale:'en-US'}))
    const popup = client.waitForEvent('window')
    await page.getByRole('button',{name:en.desktop.quickPaste,exact:true}).first().click()
    const quickPaste = await popup
    await expect(quickPaste.getByRole('searchbox')).toBeVisible()
    await expectInterfaceFamily(quickPaste)
    await quickPaste.keyboard.press('Escape')

    expect(await page.evaluate(()=>window.takwed.startCapture())).toMatchObject({ok:true})
    const overlay = client.windows().find(window => window.url().endsWith('view=overlay'))
    expect(overlay).toBeDefined()
    await expect(overlay!.locator('.capture-background')).toBeVisible()
    await expectInterfaceFamily(overlay!)
    const openingEditor = client.waitForEvent('window')
    await overlay!.mouse.click(100,120)
    const editor = await openingEditor
    await expect(editor.getByRole('button',{name:en.desktop.saveAs,exact:true})).toBeVisible()
    await expectInterfaceFamily(editor)
  } finally {
    await client.close()
    await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150})
  }
})
