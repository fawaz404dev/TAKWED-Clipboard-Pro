import { basename, dirname, isAbsolute, join, normalize } from 'node:path'
import { existsSync } from 'node:fs'
import type { StartupStatus } from '../shared/model'
import { AppFailure } from './failure'

export const startupArgument = '--startup-hidden'
const legacyArgument = '--hidden'
export const isStartupLaunch = (argv:readonly string[]) =>
  argv.slice(1).some(arg => arg === startupArgument || arg === legacyArgument)

type Entry = { path:string; args:string[] }
type Registry = Pick<Electron.App,'isPackaged'|'getLoginItemSettings'|'setLoginItemSettings'>
export type StartupSnapshot = {
  entry:Entry|null
  approved:boolean
  status:StartupStatus
}

const unknown:StartupSnapshot = {entry:null,approved:false,status:'unavailable'}
const samePath = (left:string,right:string) => normalize(left).toLowerCase() === normalize(right).toLowerCase()
const hiddenEntry = (args:string[]) => args.length === 1 && (args[0] === startupArgument || args[0] === legacyArgument)

export class WindowsStartup {
  readonly supported:boolean

  constructor(private app:Registry, private name:string, private path:string,
    private readEntry:(() => Entry|null)|undefined,
    private log:(event:'startup-read'|'startup-enable'|'startup-disable'|'startup-rollback'|'startup-migrate',state:string) => void) {
    this.supported = process.platform === 'win32' && app.isPackaged && Boolean(readEntry) &&
      basename(path).toLowerCase() === 'takwed clipboard pro.exe' &&
      existsSync(join(dirname(path),'Uninstall TAKWED Clipboard Pro.exe'))
  }

  read():StartupSnapshot {
    if (!this.supported || !this.readEntry) return unknown
    try {
      const entry = this.readEntry()
      if (!entry) return {entry,approved:false,status:'disabled'}
      if (!isAbsolute(entry.path)) return {entry,approved:false,status:'misconfigured'}
      const info = this.app.getLoginItemSettings(entry)
      // Electron's Windows launchItems.args omits Chromium switches. Use the
      // actual command for arguments and Electron's named item for approval.
      const row = info.launchItems.find(item => item.scope === 'user' && item.name.toLowerCase() === this.name.toLowerCase() &&
        samePath(item.path,entry.path))
      if (!row || !samePath(entry.path,this.path) || !hiddenEntry(entry.args)) {
        return {entry,approved:row?.enabled === true,status:'misconfigured'}
      }
      return {entry,approved:row.enabled,status:row.enabled ? 'enabled' : 'blocked'}
    } catch {
      return unknown
    }
  }

  set(enabled:boolean) {
    if (!this.supported) throw new AppFailure('STARTUP_FAILED',true)
    const event = enabled ? 'startup-enable' : 'startup-disable'
    try {
      this.app.setLoginItemSettings({name:this.name,path:this.path,args:[startupArgument],openAtLogin:enabled,enabled})
      const actual = this.read()
      this.log(event,actual.status)
      if (enabled ? actual.status === 'enabled' && actual.entry?.args[0] === startupArgument : actual.status === 'disabled') return
    } catch {
      this.log(event,'error')
    }
    throw new AppFailure('STARTUP_FAILED',true)
  }

  restore(snapshot:StartupSnapshot) {
    if (!snapshot.entry || !isAbsolute(snapshot.entry.path)) {
      this.set(false)
    } else {
      this.app.setLoginItemSettings({...snapshot.entry,name:this.name,openAtLogin:true,enabled:snapshot.approved})
      const actual = this.read()
      if (actual.status !== snapshot.status || actual.approved !== snapshot.approved ||
        !actual.entry || !samePath(actual.entry.path,snapshot.entry.path) ||
        actual.entry.args.length !== snapshot.entry.args.length ||
        actual.entry.args.some((arg,index) => arg !== snapshot.entry?.args[index])) {
        throw new AppFailure('STARTUP_FAILED',true)
      }
    }
    this.log('startup-rollback',this.read().status)
  }

  reconcile(consent:boolean) {
    const current = this.read()
    this.log('startup-read',current.status)
    if (consent && current.status === 'enabled' && current.entry?.args[0] === legacyArgument) {
      try {
        this.set(true)
        this.log('startup-migrate','enabled')
      } catch {
        try { this.restore(current) } catch { this.log('startup-rollback','error') }
        this.log('startup-migrate','error')
      }
    }
  }
}
