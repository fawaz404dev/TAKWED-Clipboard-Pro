const { spawn } = require('node:child_process')
const { join } = require('node:path')

const child = spawn(require('electron'), [join(__dirname,'..','node_modules','vitest','vitest.mjs'),'run'],{
  stdio:'inherit',
  env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},
  windowsHide:true,
})
child.on('close',code => {process.exitCode=code ?? 1})
