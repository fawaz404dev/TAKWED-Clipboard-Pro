import { expect, test, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const width=320, height=240
const ink='#b42318'
const share='https://basepic.com/fixture01'
const image='https://basepic.com/fixture01.png'
let app:ElectronApplication
let main:Page
let editor:Page
let profile:string

test.beforeEach(async () => {
  const info=test.info()
  profile=await mkdtemp(join(tmpdir(),'takwed-editor-'))
  const executablePath=process.env.TAKWED_EDITOR_PACKAGED_EXE
  app=await _electron.launch(executablePath
    ? {executablePath,args:['--user-data-dir='+profile]}
    : {args:['.','--takwed-test-profile','--user-data-dir='+profile]})
  main=await app.firstWindow()
  if (executablePath) await main.evaluate(() => window.takwed.updateSettings({paused:true}))
  const onboarding=main.getByRole('dialog',{name:'Set up your workspace'})
  await onboarding.getByRole('checkbox').uncheck()
  await onboarding.getByRole('button',{name:'Start using TAKWED'}).click()
  await expect(onboarding).toBeHidden()
  const large=info.title.includes('large transparent')
  const frame=large ? {width:3840,height:2160} : {width,height}
  const png=await sharp({create:{...frame,channels:4,background:large?'#00000000':'#ffffff'}}).png().toBuffer()
  await app.evaluate(({app,screen,desktopCapturer,nativeImage,clipboard},fixture) => {
    const display=screen.getPrimaryDisplay()
    const require = process.getBuiltinModule('node:module')!.createRequire(app.getAppPath()+'/package.json')
    const addon = require(app.isPackaged ? process.resourcesPath+'/takwed_native.node'
      : app.getAppPath()+'/native/build/Release/takwed_native.node') as {captureDisplay?:unknown}
    addon.captureDisplay = undefined
    screen.getAllDisplays=() => [display]
    screen.dipToScreenRect=(_window,rect) => ({...rect,width:fixture.width,height:fixture.height})
    desktopCapturer.getSources=async () => [{
      id:'screen:fixture',name:'fixture',display_id:String(display.id),appIcon:nativeImage.createEmpty(),
      thumbnail:nativeImage.createFromBuffer(Buffer.from(fixture.bytes,'base64')),
    }]
    // Exercise the real preload, IPC, encoding and clipboard service without altering the user's clipboard.
    if (fixture.live) return
    const state=globalThis as typeof globalThis & UploadFixture & {testPng?:string}
    clipboard.write=async items => {
      const blob=await items[0]?.getType('image/png')
      if (!blob) throw new Error('Expected PNG')
      state.testPng=Buffer.from(await blob.arrayBuffer()).toString('base64')
    }
    clipboard.writeText=async value => {
      state.copyAttempts=(state.copyAttempts ?? 0)+1
      if (state.failCopy || (state.copyFailuresLeft ?? 0)>0) {
        state.copyFailuresLeft=Math.max(0,(state.copyFailuresLeft ?? 0)-1)
        throw new Error('Clipboard busy')
      }
      state.testText=value
    }
    clipboard.readText=async () => state.testText ?? ''
  },{bytes:png.toString('base64'),...frame,live:info.title.includes('real BasePic and Windows clipboard')})
})

test.afterEach(async () => {
  await app?.close()
  if (profile) await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150})
})

async function openEditor() {
  const opening=app.waitForEvent('window')
  await main.getByRole('button',{name:'Capture screenshot',exact:true}).first().click()
  const overlay=await opening
  await expect(overlay.locator('.capture-background')).toBeVisible()
  const window = await app.browserWindow(overlay)
  await expect.poll(() => window.evaluate(win => win.isVisible())).toBe(true)
  const result=app.waitForEvent('window')
  await overlay.mouse.click(60,70)
  editor=await result
  await expect(editor.getByRole('button',{name:'Save As',exact:true})).toBeEnabled()
}

const tool=(name:string) => editor.locator('.editor-tools').getByRole('button',{name,exact:true})

test('keeps capture dimensions inside the display when selecting along its edge',async () => {
  const opening=app.waitForEvent('window')
  await main.getByRole('button',{name:'Capture screenshot',exact:true}).first().click()
  const overlay=await opening
  await expect(overlay.locator('.capture-background')).toBeVisible()
  const window=await app.browserWindow(overlay)
  await expect.poll(()=>window.evaluate(win=>win.isVisible())).toBe(true)
  const viewport=await overlay.evaluate(()=>({width:innerWidth,height:innerHeight}))
  await overlay.mouse.move(viewport.width-44,viewport.height-40)
  await overlay.mouse.down()
  await overlay.mouse.move(viewport.width-3,viewport.height-3,{steps:6})
  const badge=overlay.locator('.capture-dimensions')
  await expect(badge).toBeVisible()
  const bounds=(await badge.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.y).toBeGreaterThanOrEqual(0)
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(viewport.width)
  expect(bounds.y+bounds.height).toBeLessThanOrEqual(viewport.height)
  await overlay.screenshot({path:test.info().outputPath('capture-edge-dimensions.png'),animations:'disabled'})
  const closed=overlay.waitForEvent('close')
  await overlay.keyboard.down('Escape')
  await closed
})

test('keeps the compact editor sliders readable and updates their visible values by keyboard',async () => {
  await openEditor()
  const window=await app.browserWindow(editor)
  await window.evaluate(win=>win.setSize(820,580))
  await tool('Pen').click()
  const width=editor.locator('.editor-properties').getByRole('slider',{name:'Width',exact:true})
  await expect(width).toHaveCSS('border-top-width','0px')
  await expect(width).not.toHaveCSS('accent-color','auto')
  const before=await width.getAttribute('aria-valuetext')
  await width.press('ArrowRight')
  await expect(width).not.toHaveAttribute('aria-valuetext',before!)
  const caption=editor.locator('.editor-range-caption output').first()
  await expect(caption).toHaveText((await width.getAttribute('aria-valuetext'))!)
  await expect.poll(()=>editor.locator('.editor-tools hr').evaluate(hr=>hr.getBoundingClientRect().width)).toBeGreaterThan(24)
  await editor.screenshot({path:test.info().outputPath('compact-editor-sliders.png'),animations:'disabled'})
})

async function chooseFormat(format:string) {
  await editor.getByRole('combobox',{name:'Format'}).click()
  await editor.getByRole('option',{name:format === 'webp' ? 'WebP' : format.toUpperCase(),exact:true}).click()
}
const zoom=async (value:number) => {
  await editor.getByRole('combobox',{name:'Zoom'}).selectOption(String(value))
  await expect.poll(async () => Math.round((await editor.locator('.editor-canvas-stack').boundingBox())?.width ?? 0)).toBe(width*value)
}
type XY=readonly [number,number]
async function clientPoint(point:XY) {
  const box=await editor.locator('.editor-canvas-stack').boundingBox()
  if (!box) throw new Error('Missing canvas')
  return {x:box.x+point[0]*box.width/width,y:box.y+point[1]*box.height/height}
}
async function drag(from:XY,to:XY) {
  const a=await clientPoint(from)
  const b=await clientPoint(to)
  await editor.mouse.move(a.x,a.y)
  await editor.mouse.down()
  await editor.mouse.move(b.x,b.y,{steps:6})
  await editor.mouse.up()
}
async function click(point:XY) {
  const {x,y}=await clientPoint(point)
  await editor.mouse.click(x,y)
}

async function pixels() {
  await app.evaluate(() => { delete (globalThis as typeof globalThis & {testPng?:string}).testPng })
  await editor.getByRole('button',{name:'Copy',exact:true}).click()
  const output=()=>app.evaluate(() => (globalThis as typeof globalThis & {testPng?:string}).testPng)
  await expect.poll(output).toBeTruthy()
  const png=Buffer.from((await output())!,'base64')
  return sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true})
}

function colorBounds(data:Buffer, filter:(r:number,g:number,b:number)=>boolean) {
  let left=width, top=height, right=-1, bottom=-1, count=0
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const i=(y*width+x)*4
    if (!filter(data[i]!,data[i+1]!,data[i+2]!)) continue
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++
  }
  return {left,top,right,bottom,count}
}
const red=(r:number,g:number,b:number)=>r>120 && g<100 && b<100
async function redBounds() {
  return colorBounds((await pixels()).data,red)
}
function near(actual:number,expected:number) {
  expect(Math.abs(actual-expected)).toBeLessThanOrEqual(2)
}
async function setStroke() {
  const field=editor.getByRole('textbox',{name:'Stroke color HEX'})
  await field.fill(ink)
  await field.press('Enter')
}

test('keeps every rectangle handle anchored and preserves image coordinates at six zooms',async () => {
  await openEditor()
  await zoom(1)
  await tool('Rectangle').click()
  await setStroke()
  await drag([90,60],[182,142])
  await expect(tool('Select / Move')).toHaveAttribute('aria-pressed','true')
  await expect(tool('Duplicate')).toBeEnabled()
  const baseline=await redBounds()
  near(baseline.left,88);near(baseline.top,58);near(baseline.right,183);near(baseline.bottom,143)

  const handles:Array<{from:XY;to:XY;x?:'left'|'right';y?:'top'|'bottom'}>=[
    {from:[88,58],to:[62,39],x:'right',y:'bottom'},{from:[184,58],to:[207,40],x:'left',y:'bottom'},
    {from:[88,144],to:[60,166],x:'right',y:'top'},{from:[184,144],to:[205,167],x:'left',y:'top'},
    {from:[88,101],to:[62,101],x:'right'},{from:[184,101],to:[208,101],x:'left'},
    {from:[136,58],to:[136,38],y:'bottom'},{from:[136,144],to:[136,167],y:'top'},
  ]
  for (const handle of handles) {
    await drag(handle.from,handle.to)
    const resized=await redBounds()
    if (handle.x) near(resized[handle.x],baseline[handle.x])
    else {near(resized.left,baseline.left);near(resized.right,baseline.right)}
    if (handle.y) near(resized[handle.y],baseline[handle.y])
    else {near(resized.top,baseline.top);near(resized.bottom,baseline.bottom)}
    expect(resized.count).toBeGreaterThan(baseline.count)
    await editor.getByRole('button',{name:'Undo',exact:true}).click()
    await expect(editor.getByRole('button',{name:'Redo',exact:true})).toBeEnabled()
    await click([133,99])
  }
  await drag([88,101],[226,101])
  const crossed=await redBounds()
  near(crossed.left,180)
  expect(crossed.right).toBeGreaterThan(220)
  await editor.getByRole('button',{name:'Undo',exact:true}).click()
  await editor.getByRole('button',{name:'Redo',exact:true}).click()
  near((await redBounds()).left,crossed.left)
  await editor.getByRole('button',{name:'Undo',exact:true}).click()

  for (const value of [.5,.75,1,1.25,1.5,2]) {
    await zoom(value)
    await click([133,99])
    await drag([133,99],[149,112])
    const moved=await redBounds()
    near(moved.left,baseline.left+16);near(moved.top,baseline.top+13)
    await drag([200,157],[217,170])
    const resized=await redBounds()
    near(resized.left,moved.left);near(resized.top,moved.top)
    expect(resized.right).toBeGreaterThan(moved.right+10)
    await editor.getByRole('button',{name:'Undo',exact:true}).click()
    await editor.getByRole('button',{name:'Undo',exact:true}).click()
    near((await redBounds()).left,baseline.left)
  }
  await zoom(1)
  await tool('Rectangle').click()
  await setStroke()
  await drag([244,34],[318,82])
  near((await redBounds()).right,319)
  await drag([324,58],[284,58])
  expect((await redBounds()).right).toBeLessThan(292)
  await editor.getByRole('button',{name:'Undo',exact:true}).click()
  near((await redBounds()).right,319)
  await editor.getByRole('button',{name:'Undo',exact:true}).click()
  near((await redBounds()).right,baseline.right)
  await editor.getByRole('combobox',{name:'Zoom'}).selectOption('0')
  await app.evaluate(({BrowserWindow}) => {
    BrowserWindow.getAllWindows().find(window=>window.webContents.getURL().includes('view=editor'))?.setSize(840,590)
  })
  near((await redBounds()).top,baseline.top)
  await zoom(2)
  const viewport=editor.locator('.editor-canvas-area')
  await viewport.focus()
  await editor.keyboard.down('Space')
  await drag([150,125],[84,85])
  await editor.keyboard.up('Space')
  await expect.poll(() => viewport.evaluate(area => area.scrollLeft)).toBeGreaterThan(50)
  const surface=await editor.locator('.upper-canvas').boundingBox()
  const visible=await viewport.boundingBox()
  expect(surface!.width).toBeLessThanOrEqual(visible!.width)
  near((await redBounds()).left,baseline.left)
  await click([133,99])
  await drag([133,99],[148,112])
  near((await redBounds()).left,baseline.left+15)
})

test('keeps circles and squares constrained and edits overlapping ellipses, paths, segments and text',async () => {
  await openEditor()
  await zoom(1)
  await tool('Circle').click()
  await setStroke()
  await drag([68,49],[166,122])
  const circle=await redBounds()
  near(circle.right-circle.left,circle.bottom-circle.top)
  for (const [x,y,sx,sy] of [
    [circle.left,circle.top,-1,-1],[circle.right,circle.top,1,-1],
    [circle.left,circle.bottom,-1,1],[circle.right,circle.bottom,1,1],
  ] as const) {
    await drag([x,y],[x+sx*20,y+sy*11])
    const resized=await redBounds()
    near(resized.right-resized.left,resized.bottom-resized.top)
    expect(resized.right-resized.left).toBeGreaterThan(circle.right-circle.left)
    await editor.getByRole('button',{name:'Undo',exact:true}).click()
    await click([(circle.left+circle.right)/2,(circle.top+circle.bottom)/2])
  }
  await tool('Delete').click()
  await tool('Square').click()
  await setStroke()
  await drag([55,55],[118,102])
  const square=await redBounds()
  near(square.right-square.left,square.bottom-square.top)
  await tool('Delete').click()

  await tool('Ellipse').click()
  await setStroke()
  await drag([74,50],[188,125])
  const oval=await redBounds()
  await drag([190,87.5],[218,87.5])
  const expanded=await redBounds()
  near(expanded.top,oval.top);near(expanded.bottom,oval.bottom);near(expanded.left,oval.left)
  expect(expanded.right).toBeGreaterThan(oval.right+20)
  await tool('Rectangle').click()
  await setStroke()
  await drag([99,61],[152,108])
  await click([120,83])
  await expect(editor.getByRole('heading',{name:'Rectangle',exact:true})).toBeVisible()
  await tool('Duplicate').click()
  await tool('Send to back').click()
  await editor.getByRole('textbox',{name:'Fill color HEX'}).fill('#087af4')
  await editor.getByRole('textbox',{name:'Fill color HEX'}).press('Enter')
  await editor.getByRole('slider',{name:'Fill opacity'}).press('End')
  await expect.poll(async () => colorBounds((await pixels()).data,(r,g,b)=>r<65&&g>80&&b>175).count).toBeGreaterThan(250)

  for (const [name,start,end] of [
    ['Pen',[30,193],[120,193]],['Highlighter',[35,213],[123,213]],
    ['Line',[190,171],[260,172]],['Arrow',[187,197],[271,204]],
  ] as const) {
    await tool(name).click()
    await setStroke()
    await drag(start,end)
    await expect(editor.getByRole('heading',{name,exact:true})).toBeVisible()
    if (name==='Arrow') {
      await editor.getByRole('slider',{name:'Arrowhead size'}).press('ArrowRight')
      await drag(end,[167,187])
      await expect(tool('Duplicate')).toBeEnabled()
    }
  }
  await tool('Text').click()
  await click([26,18])
  const add=editor.getByRole('dialog',{name:'Add text'})
  await add.getByRole('textbox',{name:'Text'}).fill('العربية English\nSecond line')
  await add.getByRole('button',{name:'Add text'}).click()
  await editor.getByRole('combobox',{name:'Font',exact:true}).selectOption('Cairo')
  await editor.getByRole('combobox',{name:'Text direction',exact:true}).selectOption('rtl')
  await editor.getByRole('slider',{name:'Text stroke',exact:true}).press('ArrowRight')
  await expect(tool('Duplicate')).toBeEnabled()
  const output=await pixels()
  expect(output.info.width).toBe(width)
  expect(output.info.height).toBe(height)
  await editor.screenshot({path:test.info().outputPath('editor-annotations.png'),animations:'disabled'})
  await main.evaluate(() => window.takwed.updateSettings({locale:'ar-EG',theme:'dark'}))
  await expect(editor.locator('html')).toHaveAttribute('dir','rtl')
  await expect(editor.locator('html')).toHaveAttribute('data-theme','dark')
  await expect(editor.locator('.editor-view')).toHaveAttribute('dir','ltr')
  await editor.getByRole('button',{name:'نسخ',exact:true}).click()
  await expect(editor.getByRole('status').filter({hasText:'تم النسخ إلى الحافظة'})).toBeVisible()
  const rtl=await app.evaluate(() => (globalThis as typeof globalThis & {testPng?:string}).testPng)
  expect((await sharp(Buffer.from(rtl!,'base64')).ensureAlpha().raw().toBuffer()).equals(output.data)).toBe(true)
  await editor.screenshot({path:test.info().outputPath('editor-annotations-ar-dark.png'),animations:'disabled'})
})

type Behavior='success'|'offline'|'timeout'|'invalid'|'rejected'|'large'|'unsupported'|'rate'|'delay'
type UploadFixture = {
  requests:number; posted?:string; opened?:string; testText?:string; failCopy?:boolean;
  copyAttempts?:number; copyFailuresLeft?:number; behavior?:Behavior
}
async function providerFixture() {
  await app.evaluate(({shell},details) => {
    const state=globalThis as typeof globalThis & UploadFixture
    state.requests=0
    shell.openExternal=async url => {state.opened=url}
    globalThis.fetch=async (url,init) => {
      if (String(url)!=='https://basepic.com/api/v1/images' || init?.method !== 'POST') {
        throw new Error('Unexpected provider request')
      }
      state.requests++
      state.posted=Buffer.from(init.body as Uint8Array).toString('base64')
      const signal=init.signal
      if (state.behavior==='delay') {
        await new Promise<void>((resolve,reject) => {
          const timer=setTimeout(resolve,400)
          signal?.addEventListener('abort',() => {clearTimeout(timer);reject(signal.reason)},{once:true})
        })
      }
      if (state.behavior==='offline') throw new TypeError('fetch failed')
      if (state.behavior==='timeout') throw new DOMException('Timed out','TimeoutError')
      if (state.behavior==='rejected') return new Response(null,{status:403})
      if (state.behavior==='large') return new Response(null,{status:413})
      if (state.behavior==='unsupported') return new Response(null,{status:415})
      if (state.behavior==='rate') return new Response(null,{status:429})
      return Response.json({
        id:'fixture01',page_url:state.behavior === 'invalid' ? 'https://basepic.com/api/v1/images' : details.share,
        image_url:details.image,delete_key:'synthetic-test-key',
      },{status:201})
    }
  },{share,image})
}
async function upload() {
  await editor.getByRole('button',{name:'Upload',exact:true}).click()
  await editor.getByRole('dialog',{name:'Upload',exact:true}).getByRole('button',{name:'Confirm',exact:true}).click()
}
async function state() {
  return app.evaluate(() => {
    const {requests,posted,opened,testText,copyAttempts}=globalThis as typeof globalThis & UploadFixture
    return {requests,posted,opened,testText,copyAttempts}
  })
}
test('uploads the current image, verifies automatic copy and retries copy without re-uploading',async () => {
  await providerFixture()
  await openEditor()
  await app.evaluate(() => {(globalThis as typeof globalThis & UploadFixture).copyFailuresLeft=1})
  await upload()
  const done=editor.getByRole('dialog',{name:'Image uploaded'})
  await expect(done.getByRole('textbox',{name:'Share link'})).toHaveValue(share)
  await expect(done.getByRole('status')).toHaveText('Link copied to the clipboard.')
  expect((await state()).testText).toBe(share)
  expect((await state()).requests).toBe(1)
  expect((await state()).copyAttempts).toBe(2)
  const unedited=Buffer.from((await state()).posted!,'base64')
  const uneditedPixels=await sharp(unedited).ensureAlpha().raw().toBuffer()
  expect(colorBounds(uneditedPixels,red).count).toBe(0)
  await done.getByRole('button',{name:'Open link'}).click()
  await expect.poll(async () => (await state()).opened).toBe(share)
  await done.getByRole('button',{name:'Return to editor'}).click()
  await expect(done).toBeHidden()
  await editor.getByRole('button',{name:'Last upload link'}).click()
  await expect(done.getByRole('textbox',{name:'Share link'})).toHaveValue(share)
  await expect(done.getByRole('status')).toHaveText('Link copied to the clipboard.')
  expect((await state()).requests).toBe(1)
  await done.getByRole('button',{name:'Return to editor'}).click()

  await zoom(1.25)
  await tool('Rectangle').click()
  await setStroke()
  await drag([70,50],[166,130])
  await drag([110,90],[130,108])
  await drag([188,150],[206,166])
  await editor.getByRole('textbox',{name:'Fill color HEX'}).fill(ink)
  await editor.getByRole('textbox',{name:'Fill color HEX'}).press('Enter')
  await editor.getByRole('slider',{name:'Fill opacity'}).press('End')
  await editor.getByRole('button',{name:'Undo',exact:true}).click()
  await editor.getByRole('button',{name:'Redo',exact:true}).click()
  const flattened=await pixels()
  expect(colorBounds(flattened.data,red).count).toBeGreaterThan(5_000)

  await app.evaluate(() => {
    const fixture=globalThis as typeof globalThis & UploadFixture
    fixture.failCopy=true
    fixture.behavior='delay'
    delete fixture.testText
  })
  // Upload always posts PNG, including when JPEG is selected for local export.
  await chooseFormat('jpeg')
  await upload()
  await expect(editor.getByRole('progressbar',{name:'Uploading image'})).toBeVisible()
  await expect(editor.locator('.editor-top').getByRole('button',{name:'Upload',exact:true,includeHidden:true})).toBeDisabled()
  await expect(done.getByRole('status')).toContainText('The link could not be copied')
  await expect(done.getByRole('textbox',{name:'Share link'})).toHaveValue(share)
  expect((await state()).testText).toBeUndefined()
  const annotated=await sharp(Buffer.from((await state()).posted!,'base64')).ensureAlpha().raw().toBuffer()
  expect(annotated.equals(flattened.data)).toBe(true)
  await app.evaluate(() => {(globalThis as typeof globalThis & UploadFixture).failCopy=false})
  const copy=done.getByRole('button',{name:'Copy link'})
  await copy.click()
  await expect(done.getByRole('status')).toHaveText('Link copied to the clipboard.')
  expect((await state()).testText).toBe(share)
  expect((await state()).requests).toBe(2)
  await done.getByRole('button',{name:'Return to editor'}).click()
  await editor.getByRole('button',{name:'Last upload link'}).click()
  await expect(done.getByRole('status')).toHaveText('Link copied to the clipboard.')
  await editor.screenshot({path:test.info().outputPath('editor-upload-result.png'),animations:'disabled'})

  await main.getByRole('navigation').getByRole('button',{name:'Image Uploads'}).click()
  await expect(main.locator('.data-row img')).toHaveCount(2)
  await expect(main.getByText(share,{exact:true})).toHaveCount(2)
  const historyRow=main.locator('.data-row').first()
  await expect(historyRow).toContainText('BasePic')
  await expect(historyRow).toContainText('Uploaded')
  await expect(historyRow.getByRole('button',{name:'Open link'})).toBeEnabled()
  await app.evaluate(() => {delete (globalThis as typeof globalThis & UploadFixture).testText})
  await historyRow.getByRole('button',{name:'Copy link'}).click()
  await expect.poll(async () => (await state()).testText).toBe(share)
  expect((await state()).requests).toBe(2)
  const nextCapture=app.waitForEvent('window')
  await done.getByRole('button',{name:'Capture another'}).click()
  const overlay=await nextCapture
  await expect(overlay.locator('.capture-background')).toBeVisible()
  await expect.poll(() => editor.isClosed()).toBe(true)
})

test('reports a missing share link when the running backend returns a legacy upload acknowledgement',async () => {
  await openEditor()
  await app.evaluate(({ipcMain}) => {
    ipcMain.removeHandler('editor:export')
    ipcMain.handle('editor:export',() => ({ok:true,data:'done'}))
  })
  await upload()
  await expect(editor.getByRole('alert')).toContainText('The editor did not receive a share link.')
  await expect(editor.getByRole('dialog',{name:'Image uploaded'})).toBeHidden()
  await expect(editor.getByRole('button',{name:'Last upload link'})).toHaveCount(0)
  expect((await state()).testText).toBeUndefined()
})

test('shows provider and cancellation failures without URL or clipboard success',async () => {
  await providerFixture()
  await openEditor()
  for (const [behavior,message] of [
    ['offline','Could not connect to BasePic'],['timeout','BasePic took too long'],
    ['invalid','The upload response could not be verified'],['rejected','BasePic could not complete the request'],
    ['large','exceeds the provider'],['unsupported','BasePic rejected the image format'],
    ['rate','BasePic has limited requests'],
  ] as const) {
    await app.evaluate((_electron,value) => {(globalThis as typeof globalThis & UploadFixture).behavior=value},behavior)
    await upload()
    await expect(editor.getByRole('alert').filter({hasText:message})).toBeVisible()
    await expect(editor.getByRole('dialog',{name:'Image uploaded'})).toHaveCount(0)
  }
  await app.evaluate(() => {(globalThis as typeof globalThis & UploadFixture).behavior='delay'})
  await upload()
  await expect.poll(async () => (await state()).requests).toBe(8)
  await editor.getByRole('dialog',{name:'Uploading image'}).getByRole('button',{name:'Cancel'}).click()
  await expect(editor.getByRole('alert').filter({hasText:'The upload request was cancelled.'})).toBeVisible()
  expect((await state()).testText).toBeUndefined()
})

test('preserves the flattened pixels in Save As and the print document',async () => {
  await openEditor()
  const formatPicker=editor.getByRole('combobox',{name:'Format'})
  await formatPicker.click()
  await expect(editor.getByRole('listbox',{name:'Format'})).toBeVisible()
  await editor.screenshot({path:test.info().outputPath('editor-format-menu.png'),animations:'disabled',scale:'css'})
  await formatPicker.press('Escape')
  await zoom(.75)
  await tool('Rectangle').click()
  await setStroke()
  await drag([45,52],[211,134])
  const expected=(await pixels()).data
  await app.evaluate(({dialog,app:electron},directory) => {
    dialog.showSaveDialog=async (windowOrOptions,options?) => {
      const preferences=(options ?? windowOrOptions) as Electron.SaveDialogOptions
      return {canceled:false,filePath:directory + '/' + preferences.defaultPath?.split(/[\\/]/).at(-1)}
    }
    electron.on('browser-window-created',(_event,window) => {
      const content=window.webContents
      const print=content.print.bind(content)
      content.print=(options,callback) => {
        if (!content.getURL().includes('/print/')) return print(options,callback)
        void content.executeJavaScript(`
          document.images[0].decode().then(async () => {
            const canvas = document.createElement('canvas')
            canvas.width = document.images[0].naturalWidth
            canvas.height = document.images[0].naturalHeight
            canvas.getContext('2d').drawImage(document.images[0],0,0)
            return canvas.toDataURL().split(',')[1]
          })
        `).then(value => {
          const fixture=globalThis as typeof globalThis & {printed?:string;holdPrint?:boolean}
          fixture.printed=value
          if (!fixture.holdPrint) callback?.(true,'')
        },() => callback?.(false,'Print fixture failed'))
      }
    })
  },profile)
  for (const format of ['png','jpeg','webp']) {
    await chooseFormat(format)
    await editor.getByRole('button',{name:'Save As'}).click()
    const findFile=async () => (await readdir(profile)).find(name =>
      name.startsWith('TAKWED_') && name.endsWith('.'+(format==='jpeg'?'jpg':format)))
    await expect.poll(findFile).toBeTruthy()
    const file=await findFile()
    const buffer=await readFile(join(profile,file!))
    const encoder=sharp(buffer)
    expect(await encoder.metadata()).toMatchObject({format,width,height})
    const decoded=await encoder.ensureAlpha().raw().toBuffer()
    if (format==='png') expect(decoded.equals(expected)).toBe(true)
    else expect(colorBounds(decoded,red).count).toBeGreaterThan(1000)
  }
  await editor.evaluate(() => {
    const urls=new Map<string,Blob>()
    const create=URL.createObjectURL.bind(URL)
    URL.createObjectURL=object => {
      const url=create(object)
      if (object instanceof Blob) urls.set(url,object)
      return url
    }
    const fixture=window as Window & {previewFixtures?:Map<string,Blob>}
    fixture.previewFixtures=urls
  })
  await editor.getByRole('button',{name:'Print',exact:true}).click()
  const preview=editor.getByRole('dialog',{name:'Print preview'})
  const previewPng=await preview.getByRole('img',{name:'Print preview'}).evaluate(async element => {
    const image=element as HTMLImageElement
    await image.decode()
    const urls=(window as Window & {previewFixtures?:Map<string,Blob>}).previewFixtures
    const blob=urls?.get(image.src)
    if (!blob) throw new Error('Expected the flattened preview blob')
    return await new Promise<string>((resolve,reject) => {
      const reader=new FileReader()
      reader.onload=()=>resolve(String(reader.result).split(',')[1]!)
      reader.onerror=()=>reject(reader.error)
      reader.readAsDataURL(blob)
    })
  })
  const previewPixels=await sharp(Buffer.from(previewPng,'base64')).ensureAlpha().raw().toBuffer()
  expect(previewPixels.equals(expected)).toBe(true)
  await editor.screenshot({path:test.info().outputPath('editor-print-preview.png'),animations:'disabled'})
  await preview.getByRole('button',{name:'Print',exact:true}).click()
  const printed=()=>app.evaluate(() => (globalThis as typeof globalThis & {printed?:string}).printed)
  await expect.poll(printed).toBeTruthy()
  const decoded=await sharp(Buffer.from((await printed())!,'base64')).ensureAlpha().raw().toBuffer()
  expect(decoded.equals(expected)).toBe(true)
  await expect(preview).toBeHidden()

  await app.evaluate(() => {(globalThis as typeof globalThis & {holdPrint?:boolean}).holdPrint=true})
  await editor.getByRole('button',{name:'Print',exact:true}).click()
  await preview.getByRole('button',{name:'Print',exact:true}).click()
  const printWindows=()=>app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().filter(window => window.webContents.getURL().includes('/print/')).length)
  await expect.poll(printWindows).toBe(1)
  await preview.getByRole('button',{name:'Return to editor'}).click()
  await expect.poll(printWindows).toBe(0)
  await expect(editor.getByRole('button',{name:'Print',exact:true})).toBeEnabled()
})

test('commits a synthetic upload with real BasePic and Windows clipboard',async () => {
  const file=process.env.TAKWED_EDITOR_URL_FILE
  const initial=Number(process.env.TAKWED_CLIPBOARD_FIXTURE_SEQUENCE)
  test.skip(!file || !Number.isSafeInteger(initial),'Run via test-clipboard-live.ps1 -EditorUploadFixture.')
  await app.evaluate(({clipboard},fixture) => {
    const require=process.getBuiltinModule('node:module')!.createRequire(process.cwd()+'/package.json')
    const fs=require('node:fs') as typeof import('node:fs')
    const native=require('./native/build/Release/takwed_native.node') as {sequence():number}
    const write=clipboard.writeText.bind(clipboard)
    let expected=fixture.initial
    clipboard.writeText=async text => {
      if (native.sequence()!==expected) throw new Error('Clipboard changed before test write')
      if (!/^https:\/\/basepic\.com\/[a-z\d_-]{1,80}\/?$/i.test(text)) throw new Error('Unexpected test URL')
      fs.writeFileSync(fixture.file,text,'utf8')
      await write(text)
      expected=native.sequence()
    }
  },{file:file!,initial})
  await openEditor()
  try {
    await upload()
    const success=editor.getByRole('dialog',{name:'Image uploaded'})
    await expect(success.getByRole('status')).toHaveText('Link copied to the clipboard.',{timeout:20_000})
    const link=await success.getByRole('textbox',{name:'Share link'}).inputValue()
    expect(await app.evaluate(({clipboard}) => clipboard.readText())).toBe(link)
    await success.getByRole('button',{name:'Copy link'}).click()
    await expect(success.getByRole('status')).toHaveText('Link copied to the clipboard.')
    expect(await app.evaluate(({clipboard}) => clipboard.readText())).toBe(link)
    await editor.screenshot({path:test.info().outputPath('editor-real-upload-result.png'),animations:'disabled'})
    await success.getByRole('button',{name:'Return to editor'}).click()
    await main.evaluate(() => window.takwed.updateSettings({locale:'ar-EG',theme:'dark'}))
    await expect(editor.locator('html')).toHaveAttribute('dir','rtl')
    await editor.getByRole('button',{name:'رابط آخر رفع',exact:true}).click()
    const arabic=editor.getByRole('dialog',{name:'تم رفع الصورة'})
    await expect(arabic.getByRole('textbox',{name:'رابط المشاركة'})).toHaveValue(link)
    await expect(arabic.getByRole('button',{name:'نسخ الرابط'})).toBeEnabled()
    await expect(arabic.getByRole('status')).toHaveText('تم نسخ الرابط إلى الحافظة.')
    await editor.screenshot({path:test.info().outputPath('editor-real-upload-ar-dark.png'),animations:'disabled'})
    const publicPage=await fetch(link,{signal:AbortSignal.timeout(10_000),redirect:'error'})
    expect(publicPage.ok).toBe(true)
    await publicPage.body?.cancel()
  } finally {
    const deleted=await main.evaluate(async () => {
      const list=await window.takwed.uploads()
      if (!list.ok) return false
      for (const record of list.data) {
        const result=await window.takwed.uploadAction({id:record.id,mode:'deleteRemote'})
        if (!result.ok) return false
      }
      return true
    })
    expect(deleted).toBe(true)
  }
})

test('limits preview memory and keeps large transparent exports at native resolution',async () => {
  await openEditor()
  await editor.getByRole('combobox',{name:'Zoom'}).selectOption('2')
  const area=editor.locator('.editor-canvas-area')
  const layer=editor.locator('.upper-canvas')
  await expect.poll(() => area.evaluate(element => element.scrollWidth)).toBeGreaterThanOrEqual(7680)
  const limits=await layer.evaluate(element => ({
    width:(element as HTMLCanvasElement).width,height:(element as HTMLCanvasElement).height,
    dpi:window.devicePixelRatio,
  }))
  const viewport=await area.boundingBox()
  expect(limits.width).toBeLessThanOrEqual(Math.ceil(viewport!.width*limits.dpi))
  expect(limits.height).toBeLessThanOrEqual(Math.ceil(viewport!.height*limits.dpi))
  await area.evaluate(element => {element.scrollLeft=element.scrollWidth;element.scrollTop=element.scrollHeight})
  const stack=editor.locator('.editor-canvas-stack')
  await expect.poll(async () => (await stack.boundingBox())?.x).toBeLessThan(-5000)
  const bounds=await stack.boundingBox()
  const x=bounds!.x+7680-146,y=bounds!.y+4320-100
  await tool('Rectangle').click()
  await setStroke()
  await editor.mouse.move(x,y)
  await editor.mouse.down()
  await editor.mouse.move(x+100,y+64,{steps:6})
  await editor.mouse.up()
  await expect(tool('Duplicate')).toBeEnabled()
  await app.evaluate(({dialog},directory) => {
    dialog.showSaveDialog=async (target,options?) => {
      const settings=(options ?? target) as Electron.SaveDialogOptions
      const extension=settings.defaultPath?.endsWith('.jpg') ? 'jpg':'png'
      return {canceled:false,filePath:directory+'/large.'+extension}
    }
  },profile)
  for (const [format,extension] of [['png','png'],['jpeg','jpg']] as const) {
    await chooseFormat(format)
    await editor.getByRole('button',{name:'Save As'}).click()
    const file=join(profile,'large.'+extension)
    await expect.poll(() => readFile(file).then(()=>true,()=>false)).toBe(true)
    const output=sharp(file)
    expect(await output.metadata()).toMatchObject({format,width:3840,height:2160})
    const corner=await output.clone().extract({left:0,top:0,width:1,height:1}).ensureAlpha().raw().toBuffer()
    if (format==='png') expect(corner[3]).toBe(0)
    else expect([...corner]).toEqual([255,255,255,255])
    const mark=await output.extract({left:3764,top:2107,width:57,height:39}).ensureAlpha().raw().toBuffer()
    let redPixels=0
    for(let index=0;index<mark.length;index+=4) if (red(mark[index]!,mark[index+1]!,mark[index+2]!)) redPixels++
    expect(redPixels).toBeGreaterThan(100)
  }
})
