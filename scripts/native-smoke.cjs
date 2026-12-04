const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { join } = require('node:path')
const { app, BrowserWindow, desktopCapturer, screen, clipboard } = require('electron')

async function pasteFixture(bridge, token) {
  const target = spawn('powershell.exe',['-NoProfile','-Sta','-File',join(__dirname,'foreground-fixture.ps1'),'-Fixture',token],
    {windowsHide:true,stdio:['ignore','pipe','ignore']})
  let state = ''
  target.stdout.on('data',chunk => {state += chunk.toString('ascii')})
  const waitUntil = async (value, deadline) => {
    while (!state.includes(value) && Date.now() < deadline && target.exitCode === null) {
      await new Promise(resolve => setTimeout(resolve,25))
    }
    return state.includes(value)
  }
  let popup
  try {
    assert(await waitUntil('ACTIVATED',Date.now()+5000),'The test target did not acquire foreground focus.')
    await new Promise(resolve => setTimeout(resolve,100))
    assert.equal(bridge.rememberForeground(),target.pid,'The fixture was not the active process before opening the popup.')
    popup = new BrowserWindow({width:360,height:140,alwaysOnTop:true,show:false,
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
    await popup.loadURL('about:blank')
    popup.show()
    popup.focus()
    await new Promise(resolve => setTimeout(resolve,100))
    assert(popup.isFocused(),'The native test popup did not take focus.')
    popup.hide()
    assert(bridge.restoreForeground(),'Windows declined focus restoration.')
    await new Promise(resolve => setTimeout(resolve,100))
    assert(bridge.pasteForeground(bridge.sequence()),'Windows declined Ctrl+V input.')
    assert(await waitUntil('PASTED',Date.now()+2000),state.includes('UNEXPECTED_TEXT')
      ? 'The destination received unexpected text.' : 'The destination did not receive pasted text.')
    console.info('Foreground restoration and Ctrl+V delivery passed in a separate Windows Forms process.')
  } finally {
    popup?.destroy()
    if (target.exitCode === null) target.kill()
  }
}

async function test() {
  const bridge = require('../native/build/Release/takwed_native.node')
  const events = []
  const onEvent = (kind, sequence) => events.push({ kind, sequence })
  assert.equal(bridge.setWinV(true), false)
  assert.equal(bridge.setPrintScreen(true), false)
  assert.equal(bridge.start(onEvent), true)
  try {
    assert.equal(bridge.start(onEvent), false)
    assert.equal(bridge.setWinV(true), true)
    assert.equal(bridge.setWinV(true), true)
    assert.equal(bridge.setPrintScreen(true), true)
    assert.equal(bridge.setWinV(false), true)
    assert.equal(bridge.setPrintScreen(true), true)
    assert.equal(bridge.setWinV(true), true)
    assert.equal(bridge.setPrintScreen(false), true)
    assert.equal(bridge.setWinV(false), true)
    assert.equal(typeof bridge.sequence(), 'number')
    assert.equal(typeof bridge.clipboardHasFiles(), 'boolean')
    assert.equal(typeof bridge.pasteModifiersHeld(), 'boolean')
    assert.equal(typeof bridge.ownsClipboard(bridge.sequence()), 'boolean')
    assert.equal(bridge.pasteForeground(bridge.sequence()), false)

    const live = process.argv.find(argument => argument.startsWith('--clipboard-fixture='))
    if (live) {
      const fixture = live.slice('--clipboard-fixture='.length)
      const initial = bridge.sequence()
      const expectedInitial = Number(process.argv.find(argument => argument.startsWith('--clipboard-initial='))?.split('=')[1])
      assert.equal(initial, expectedInitial, 'Clipboard changed before the fixture. No test write was attempted.')
      const { ClipboardItem } = require('electron')
      const blocked = new Blob([new Uint8Array(4)])
      await clipboard.write([new ClipboardItem({
        'text/plain':fixture,
        'text/html':'<strong>TAKWED native clipboard fixture</strong>',
        'electron application/osclipboard;format="CanIncludeInClipboardHistory"':blocked,
        'electron application/osclipboard;format="CanUploadToCloudClipboard"':blocked,
      })])
      const expected = bridge.sequence()
      assert.notEqual(expected, initial)
      assert.equal(bridge.ownsClipboard(expected),true,'The synthetic Electron write did not own the clipboard.')
      const deadline = Date.now() + 2000
      while (!events.some(event => event.kind === 'clipboard' && event.sequence === expected) && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      assert(events.some(event => event.kind === 'clipboard' && event.sequence === expected))
      assert.ok((await clipboard.readText()) === fixture, 'Fixture text differs from the clipboard')
      const items = await clipboard.read()
      const rich = items.find(item => item.types.includes('text/html'))
      assert(rich)
      assert((await (await rich.getType('text/html')).text()).includes('TAKWED native clipboard fixture'))
      console.info('Real Windows clipboard notification, plain text, and HTML passed.')
      if (process.argv.includes('--focus-fixture')) await pasteFixture(bridge,fixture)
    }

    if (process.argv.includes('--screen')) {
      const primary = screen.getPrimaryDisplay()
      const width = Math.round(primary.size.width * primary.scaleFactor)
      const height = Math.round(primary.size.height * primary.scaleFactor)
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: {width, height} })
      const source = sources.find(candidate => candidate.display_id === String(primary.id))
      assert(source, 'Primary display source missing')
      assert.deepEqual(source.thumbnail.getSize(), {width, height})
      assert.deepEqual(source.thumbnail.crop({x: 4, y: 4, width: 20, height: 30}).getSize(), {width:20, height:30})
      console.info('Primary display capture:', width, '×', height, 'at scale', primary.scaleFactor)
    }
  } finally {
    bridge.stop()
  }
  assert.equal(bridge.setWinV(true), false)
  assert.equal(bridge.start(onEvent), true)
  bridge.stop()
  bridge.stop()
  console.info('Native listener and hook lifecycle passed on Electron', process.versions.electron)
}

app.whenReady().then(test).then(() => app.exit(0), error => {
  console.error(error)
  app.exit(1)
})

