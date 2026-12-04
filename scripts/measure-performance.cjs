/* global Buffer, performance, window */
const { _electron } = require('@playwright/test')
const { mkdtemp, rm, writeFile } = require('node:fs/promises')
const { join, resolve } = require('node:path')
const { tmpdir, release, cpus } = require('node:os')
const { setTimeout: delay } = require('node:timers/promises')

const executablePath = process.argv[2] && resolve(process.argv[2])
const destination = process.argv[3] && resolve(process.argv[3])
const rows = 100_000
const libraryRows = 10_000
const idleSamples = Number(process.env.TAKWED_IDLE_SAMPLES ?? 5)
const soakCycles = Number(process.env.TAKWED_SOAK_CYCLES ?? 20)
const captureCycles = Number(process.env.TAKWED_CAPTURE_CYCLES ?? 0)
const metrics = samples => {
  const ordered = [...samples].sort((a,b) => a-b)
  const at = fraction => Math.round(ordered[Math.ceil(ordered.length*fraction)-1]*100)/100
  return {samples:ordered.length,median:at(.5),p95:at(.95),max:at(1)}
}
const timed = async work => {
  const start = performance.now()
  await work()
  return Math.round((performance.now()-start)*100)/100
}
const requireOk = async result => {
  const value = await result
  if (!value.ok) throw new Error(value.error.code)
  return value.data
}

async function run() {
  const profile = await mkdtemp(join(tmpdir(),'takwed-performance-'))
  const launch = (hidden = false) => _electron.launch({
    executablePath,
    args:[...executablePath ? [] : ['.','--takwed-test-profile'],'--user-data-dir='+profile,
      ...hidden ? ['--startup-hidden'] : []],
  })
  let app
  try {
    const start = performance.now()
    app = await launch()
    const main = await app.firstWindow()
    const startToWindowMs = Math.round(performance.now()-start)
    await main.getByRole('dialog').waitFor()
    const startToOnboardingMs = Math.round(performance.now()-start)
    await requireOk(main.evaluate(() => window.takwed.updateSettings({locale:'en-US',paused:true,onboarded:true,systemNotifications:false})))
    const nav = main.getByRole('navigation',{name:'Workspace navigation'})
    const navigate = async title => {
      await nav.getByRole('button',{name:title,exact:true}).click()
      await main.getByRole('heading',{name:title,exact:true,level:1}).waitFor()
    }
    const seedMs = await app.evaluate(({app},{rows,libraryRows}) => {
      const {join} = process.getBuiltinModule('node:path')
      const require = process.getBuiltinModule('node:module').createRequire(join(app.getAppPath(),'package.json'))
      const Sqlite = require('better-sqlite3')
      const db = new Sqlite(join(app.getPath('userData'),'data','profile.sqlite'))
      const start = performance.now()
      try {
        db.transaction(() => {
          const history = db.prepare(`INSERT INTO clipboard_history
            (id,item_type,safe_preview,search_preview,search_text,content_text,fingerprint,first_copied_at,last_copied_at,expires_at,created_at)
            VALUES (?,'text',?,?,?,?,?,?,?,'2099-01-01',?)`)
          const library = db.prepare(`INSERT INTO library_items
            (id,item_type,title,content_text,is_pinned,is_favorite,created_at,updated_at)
            VALUES (?,'text',?,?,?,?,?,?)`)
          const now = Date.now()
          for (let index=0; index<rows; index++) {
            const stamp = new Date(now-index*1000).toISOString()
            const id = 'perf-history-'+String(index).padStart(8,'0')
            const text = `fixture common row ${index}${index === rows-1 ? ' needle' : ''}`
            history.run(id,text,text,text,text,id,stamp,stamp,stamp)
            if (index<libraryRows) library.run('perf-library-'+String(index).padStart(8,'0'),text,text,
              Number(index%10===0),Number(index%3===0),stamp,stamp)
          }
        })()
        return Math.round(performance.now()-start)
      } finally { db.close() }
    },{rows,libraryRows})

    const queries = {}
    for (const [label,scope,search] of [['history','history',''],['historyCommon','history','common'],
      ['historySelective','history','needle'],['library','library',''],['libraryCommon','library','common']]) {
      const samples = []
      for (let index=0; index<15; index++) {
        samples.push(await timed(() => requireOk(main.evaluate(query => window.takwed.list(query),{scope,search,offset:0}))))
      }
      queries[label] = metrics(samples)
    }
    const historyNavigationMs = await timed(() => navigate('Clipboard History'))
    const settingsMs = await timed(() => requireOk(main.evaluate(() => window.takwed.updateSettings({compact:true}))))
    await app.evaluate(({app,dialog}) => {
      const {join} = process.getBuiltinModule('node:path')
      dialog.showSaveDialog = async () => ({canceled:false,filePath:join(app.getPath('userData'),'measured.tkwbackup')})
      const {monitorEventLoopDelay} = process.getBuiltinModule('node:perf_hooks')
      globalThis.performanceFixtureDelay = monitorEventLoopDelay({resolution:10})
      globalThis.performanceFixtureDelay.enable()
    })
    await delay(30)
    const backupMs = await timed(() => requireOk(main.evaluate(async () => {
      const passphrase = 'a deliberately synthetic benchmark passphrase'
      const result = await window.takwed.backupCreate({passphrase,confirmation:passphrase})
      if (result.ok && !result.data?.historyRecorded) throw new Error('No verified backup was recorded')
      return result
    })))
    await delay(30)
    const backupEventLoopMaxMs = await app.evaluate(() => {
      const monitor = globalThis.performanceFixtureDelay
      monitor.disable()
      delete globalThis.performanceFixtureDelay
      return Math.round(monitor.max/100_000)/10
    })
    const vaultSetupMs = await timed(() => requireOk(main.evaluate(() => window.takwed.vaultSetup({pin:'538201',confirmation:'538201'}))))
    await requireOk(main.evaluate(() => window.takwed.vaultLock()))
    const unlockMs = await timed(() => requireOk(main.evaluate(() => window.takwed.vaultUnlock('538201'))))
    await requireOk(main.evaluate(() => window.takwed.vaultLock()))

    const sample = () => app.evaluate(({app}) => {
      const processes = app.getAppMetrics()
      return {
        cpu:processes.reduce((n,item)=>n+item.cpu.percentCPUUsage,0),
        workingSetKiB:processes.reduce((n,item)=>n+(item.memory?.workingSetSize ?? 0),0),
        privateKiB:processes.reduce((n,item)=>n+(item.memory?.privateBytes ?? 0),0),
        mainHeapBytes:process.memoryUsage().heapUsed,
        mainExternalBytes:process.memoryUsage().external,
        mainArrayBufferBytes:process.memoryUsage().arrayBuffers,
        processes:processes.length,
      }
    })
    const beforePopup = await sample()
    const popupSamples = []
    let popup
    for (let index=0; index<soakCycles; index++) {
      popupSamples.push(await timed(async () => {
        const pending = !popup || popup.isClosed() ? app.waitForEvent('window') : null
        await requireOk(main.evaluate(() => window.takwed.show('popup')))
        if (pending) popup = await pending
        await popup.getByRole('searchbox').waitFor()
        await popup.locator('.record').first().waitFor()
      }))
      await requireOk(popup.evaluate(() => window.takwed.windowAction('close')))
    }
    const afterPopup = await sample()
    let capture
    if (captureCycles) {
      const width = 3840
      const height = 2160
      const png = await require('sharp')({create:{width,height,channels:4,background:'#1A3C58'}}).png().toBuffer()
      await app.evaluate(({app,screen,desktopCapturer,nativeImage},fixture) => {
        const display = screen.getPrimaryDisplay()
        const require = process.getBuiltinModule('node:module').createRequire(app.getAppPath()+'/package.json')
        const addon = require(process.resourcesPath+'/takwed_native.node')
        addon.captureDisplay = undefined
        screen.getAllDisplays = () => [display]
        screen.dipToScreenRect = (_window,rect) => ({...rect,width:fixture.width,height:fixture.height})
        desktopCapturer.getSources = async () => [{id:'screen:performance',name:'performance',display_id:String(display.id),
          appIcon:nativeImage.createEmpty(),thumbnail:nativeImage.createFromBuffer(Buffer.from(fixture.png,'base64'))}]
      },{width,height,png:png.toString('base64')})
      const captureTimes = []
      const editorTimes = []
      const before = await sample()
      for (let index=0; index<captureCycles; index++) {
        const opening = app.waitForEvent('window')
        const captureStart = performance.now()
        await requireOk(main.evaluate(() => window.takwed.startCapture()))
        const overlay = await opening
        await overlay.locator('.capture-background').waitFor()
        captureTimes.push(performance.now() - captureStart)
        const editing = app.waitForEvent('window')
        const editorStart = performance.now()
        await overlay.mouse.click(60,70)
        const editor = await editing
        await editor.getByRole('button',{name:'Save As',exact:true}).waitFor()
        editorTimes.push(performance.now() - editorStart)
        const closed = editor.waitForEvent('close')
        await requireOk(editor.evaluate(() => window.takwed.windowAction('close'))).catch(error => {
          if (!editor.isClosed()) throw error
        })
        await closed
      }
      const remaining = await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().filter(window => {
        if (window.isDestroyed()) return false
        const contents = window.webContents
        return contents && !contents.isDestroyed() && /view=(editor|overlay)$/.test(contents.getURL())
      }).length)
      if (remaining !== 0) throw new Error('A capture window survived after closing the editor')
      capture = { cycles:captureCycles,width,height,overlay:metrics(captureTimes),editor:metrics(editorTimes),before,after:await sample(),remaining }
    }
    const visibleIdle = []
    for (let index=0; index<idleSamples; index++) { await delay(1000); visibleIdle.push(await sample()) }
    const closeMs = await timed(() => app.close())
    app = undefined
    const hiddenStart = performance.now()
    app = await launch(true)
    await app.evaluate(({app}) => app.whenReady().then(() => true))
    const hiddenReadyMs = Math.round(performance.now()-hiddenStart)
    await delay(500)
    const hiddenWindowCount = await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length)
    const hiddenIdle = []
    for (let index=0; index<idleSamples; index++) { await delay(1000); hiddenIdle.push(await sample()) }
    const result = {
      host:{os:release(),logicalCpus:cpus().length},rows,libraryRows,idleSamples,soakCycles,
      startup:{startToWindowMs,startToOnboardingMs,hiddenReadyMs,hiddenWindowCount,closeMs},
      seedMs,queries,historyNavigationMs,settingsMs,backupMs,backupEventLoopMaxMs,vaultSetupMs,unlockMs,
      popup:{firstMs:popupSamples[0],warm:metrics(popupSamples.slice(1)),beforePopup,afterPopup},
      capture,visibleIdle,hiddenIdle,
    }
    await writeFile(destination,JSON.stringify(result,null,2)+'\n','utf8')
    console.log(JSON.stringify(result))
  } finally {
    await app?.close()
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200})
  }
}

if (!executablePath || !destination || !Number.isInteger(idleSamples) || idleSamples<1 ||
    !Number.isInteger(soakCycles) || soakCycles<2 || !Number.isInteger(captureCycles) || captureCycles<0) {
  throw new Error('Usage: node scripts/measure-performance.cjs <packaged-exe> <output.json>')
}
run().catch(error => {console.error(error);process.exitCode=1})
