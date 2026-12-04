import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { routes } from '../../src/shared/api'
import { keyShortcut, parseShortcut } from '../../src/shared/shortcut'
import { openDatabase } from '../../src/main/database'
import { Records } from '../../src/main/records'
import { Settings } from '../../src/main/settings'
import { ExtraShortcuts, ShortcutRegistry } from '../../src/main/shortcuts'

const schema = join(process.cwd(),'database','schema.sql')
const day = 86_400_000
const before = 'Control+Shift+Space'
const after = 'Control+Alt+V'
const capture = 'Alt+Shift+S'

function fixture() {
  const callbacks = new Map<string,() => void>()
  const denied = new Set<string>()
  const seen:string[] = []
  const native = {
    register(key:string, callback:()=>void) {
      if (callbacks.has(key) || denied.has(key)) return false
      callbacks.set(key,callback)
      return true
    },
    unregister: (key:string) => {callbacks.delete(key)},
    isRegistered: (key:string) => callbacks.has(key),
  }
  return {registry:new ShortcutRegistry(native,true,target => seen.push(target)),callbacks,denied,seen}
}

describe('Settings validation and persistence',() => {
  it('maps locale defaults and preserves valid legacy preferences',() => {
    const db = openDatabase(':memory:',schema)
    try {
      const store = new Settings(db,['ar-EG'])
      expect(store.get()).toMatchObject({locale:'ar-EG',theme:'system',quickSave:false,historyDays:30,replaceWinV:false})
      expect(store.parseStored('{"theme":"dark","captureShortcut":"Shift+Alt+Ctrl+s"}')).toMatchObject({
        theme:'dark',captureShortcut:'Control+Alt+Shift+S',recycleDays:30,replaceWinV:false,replacePrintScreen:false,
      })
      expect(store.parseStored('{"pasteShortcut":"broken"}').pasteShortcut).toBe('broken')
      expect(store.parseStored('{"closeBehavior":"exit"}').closeBehavior).toBe('tray')
      expect(routes['settings:update'].safeParse({closeBehavior:'exit'}).success).toBe(false)
      const update = {theme:'light',excludedApps:['app.exe'],historyDays:10,exportQuality:82,replaceWinV:true,replacePrintScreen:true} as const
      const result = store.update({...update,excludedApps:[...update.excludedApps]})
      expect(new Settings(db,['en-US']).get()).toEqual(result)
      expect(store.baseline().historyDays).toBe(30)
      expect(store.baseline().replaceWinV).toBe(false)
      expect(store.baseline().replacePrintScreen).toBe(false)
      expect(routes['settings:update'].safeParse({replaceWinV:'true'}).success).toBe(false)
      expect(routes['settings:update'].safeParse({replacePrintScreen:'true'}).success).toBe(false)
      expect(routes['settings:update'].safeParse({historyDays:2.5}).success).toBe(false)
      expect(routes['settings:update'].safeParse({exportPrefix:'../name'}).success).toBe(false)
      expect(routes['settings:update'].safeParse({excludedApps:['C:/app.exe']}).success).toBe(false)
      expect(routes['settings:update'].safeParse({invented:true}).success).toBe(false)
    } finally {db.close()}
  })

  it('rolls back preference writes and retention changes together',() => {
    const db = openDatabase(':memory:',schema)
    try {
      let now = 100 * day
      const store = new Settings(db,['en-US'])
      const records = new Records(db,() => now)
      const old = records.capture({type:'text',title:null,text:'old',html:null,rtf:null,blobHash:null,url:null},'old',30)
      const copy = records.insertItem(records.get('history',old),null)
      now += 4 * day
      const fresh = records.capture({type:'text',title:null,text:'fresh',html:null,rtf:null,blobHash:null,url:null},'fresh',30)
      const recycled = records.createCategory('Retained category',null)
      records.trash('category',[recycled],30)
      expect(records.retentionImpact(3,30)).toEqual({history:1,recycle:0})
      expect(() => store.update({historyDays:3}, next => {
        records.expire(next.historyDays,next.recycleDays,true)
        throw new Error('failure during commit')
      })).toThrow('failure during commit')
      expect(records.get('history',old).text).toBe('old')
      expect(store.get().historyDays).toBe(30)
      expect(new Settings(db,['en-US']).get().historyDays).toBe(30)
      store.update({historyDays:3,recycleDays:10}, next => records.expire(next.historyDays,next.recycleDays,true))
      expect(records.list({scope:'history',offset:0,search:''},true).map(row => row.id)).toEqual([fresh])
      expect(records.get('library',copy).text).toBe('old')
      expect(records.listTrash()[0]?.expiresAt).toBe(new Date(now+10*day).toISOString())
      expect(db.prepare('SELECT expires_at FROM clipboard_history WHERE id=?').get(fresh))
        .toEqual({expires_at:new Date(now+3*day).toISOString()})
    } finally {db.close()}
  })
})

describe('Shortcut recording and transaction',() => {
  it('normalizes equivalent chords and classifies editing, reserved and invalid input',() => {
    expect(parseShortcut('Shift + cTrL + space')).toEqual({accelerator:before})
    expect(parseShortcut(' ALT + Ctrl + v ')).toEqual({accelerator:after})
    expect(parseShortcut('Alt+Shift+s')).toEqual({accelerator:capture})
    expect(parseShortcut('Ctrl+Ctrl+A')).toEqual({error:'HOTKEY_INVALID'})
    expect(parseShortcut('Ctrl+Shift')).toEqual({error:'HOTKEY_INVALID'})
    expect(parseShortcut('Control+Shift+V')).toEqual({error:'HOTKEY_EDITING'})
    expect(parseShortcut('Ctrl+K')).toEqual({error:'HOTKEY_EDITING'})
    expect(parseShortcut('Win+V')).toEqual({error:'HOTKEY_RESERVED'})
    expect(parseShortcut('Control+Alt+Delete')).toEqual({error:'HOTKEY_RESERVED'})
    expect(parseShortcut('Alt+Shift+F12')).toEqual({error:'HOTKEY_RESERVED'})
    const event = {key:'س',code:'KeyS',ctrlKey:false,altKey:true,shiftKey:true,metaKey:false,getModifierState:() => false}
    expect(keyShortcut(event)).toEqual({accelerator:capture})
    expect(keyShortcut({...event,key:'لا',code:'KeyB'})).toEqual({accelerator:'Alt+Shift+B'})
    expect(keyShortcut({...event,key:'!',code:'Digit1',ctrlKey:true,altKey:false})).toEqual({accelerator:'Control+Shift+1'})
    expect(keyShortcut({...event,key:'2',code:'Numpad2'})).toEqual({error:'HOTKEY_INVALID'})
    expect(keyShortcut({...event,key:'Alt'})).toBeNull()
    expect(keyShortcut({...event,getModifierState:() => true})).toBeNull()
  })

  it('retains existing OS registrations until successful SQLite commit and rolls back every staged chord',() => {
    const {registry,callbacks,denied,seen} = fixture()
    const configured = new Map([['paste',before],['capture',capture]])
    registry.refresh(configured)
    denied.add(after)
    expect(() => registry.commit(new Map([['paste',after]]),configured,() => null)).toThrow('HOTKEY_CONFLICT')
    expect(registry.isActive('paste',before)).toBe(true)
    expect(() => registry.commit(new Map([['capture','Shift+Ctrl+Space']]),configured,() => null)).toThrow('HOTKEY_DUPLICATE')
    denied.clear()
    denied.add('Control+Shift+F9')
    expect(() => registry.commit(new Map([['paste',after],['capture','Control+Shift+F9']]),configured,() => null)).toThrow('HOTKEY_CONFLICT')
    expect([...callbacks.keys()]).toEqual([before,capture])
    expect(() => registry.commit(new Map([['paste',after]]),configured,() => {
      expect(callbacks.has(before)).toBe(true)
      expect(callbacks.has(after)).toBe(true)
      callbacks.get(after)?.()
      throw new Error('cannot write')
    })).toThrow('cannot write')
    expect(seen).toEqual([])
    expect([...callbacks.keys()]).toEqual([before,capture])
    registry.commit(new Map([['paste',after]]),configured,() => expect(callbacks.has(before)).toBe(true))
    expect(callbacks.has(before)).toBe(false)
    callbacks.get(after)?.()
    expect(seen).toEqual(['paste'])
  })

  it('sets and clears category and function bindings with actual SQLite constraints',() => {
    const db = openDatabase(':memory:',schema)
    try {
      const {registry,callbacks} = fixture()
      const records = new Records(db)
      const category = records.createCategory('Commands',null)
      const extra = new ExtraShortcuts(db,registry,() => new Map([['pasteShortcut',before]]))
      extra.refresh()
      expect(() => extra.set('openWindow','Shift+Control+Space')).toThrow('HOTKEY_DUPLICATE')
      extra.set('openWindow',after)
      extra.set(`category:${category}`,capture)
      const open = extra.list().find(binding => binding.target === 'openWindow')
      expect(open?.registered).toBe(true)
      expect(extra.list().find(binding => binding.category === 'Commands')?.registered).toBe(true)
      db.exec("CREATE TRIGGER reject_hotkey BEFORE UPDATE ON shortcut_bindings BEGIN SELECT RAISE(ABORT,'write failed'); END")
      expect(() => extra.set('openWindow','Control+Alt+F9')).toThrow('write failed')
      expect(extra.list().find(binding => binding.target === 'openWindow')).toEqual(open)
      expect(callbacks.has(after)).toBe(true)
      expect(callbacks.has('Control+Alt+F9')).toBe(false)
      extra.remove(open!.id)
      expect(callbacks.has(after)).toBe(false)
      expect(extra.list()).toHaveLength(1)
    } finally {db.close()}
  })
})
