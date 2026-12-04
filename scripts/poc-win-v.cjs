const { app, BrowserWindow } = require('electron')
const bridge = require('../native/build/Release/takwed_native.node')

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width:590,height:160,alwaysOnTop:true,autoHideMenuBar:true,
    webPreferences:{ sandbox:true,contextIsolation:true,nodeIntegration:false },
  })
  window.webContents.setWindowOpenHandler(() => ({action:'deny'}))
  window.webContents.on('will-navigate',event => event.preventDefault())
  await window.loadURL('about:blank')
  let presses = 0
  if (!bridge.start(kind => {
    if (kind !== 'quick-paste') return
    presses++
    window.setTitle('TAKWED Win+V POC — observed events: ' + presses)
    window.show()
    console.info('Exact physical Win+V event delivered.')
  }) || !bridge.setWinV(true)) {
    console.error('Unable to install the native test hook.')
    app.exit(1)
    return
  }
  window.setTitle('TAKWED Win+V POC — press Win+V. Closing restores Windows behavior.')
  setTimeout(() => app.quit(),45_000)
})
app.on('window-all-closed',() => app.quit())
app.on('before-quit',() => bridge.stop())
