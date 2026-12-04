const { spawn } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')

const manual = process.argv.includes('--manual-winv')
const profile = mkdtempSync(path.join(tmpdir(), 'takwed-native-'))
const child = spawn(require('electron'), [
  path.join(__dirname, manual ? 'poc-win-v.cjs' : 'native-smoke.cjs'),
  '--user-data-dir=' + profile,
  ...process.argv.slice(2),
], { stdio: 'inherit', windowsHide: true })

const timeout = setTimeout(() => child.kill(), manual ? 55_000 : 25_000)
child.on('close', code => {
  clearTimeout(timeout)
  rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
  process.exitCode = code ?? 1
})
