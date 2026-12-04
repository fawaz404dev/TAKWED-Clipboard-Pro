import { describe,it,expect } from 'vitest'
import { openDatabase } from '../../src/main/database'
import { Records, type Payload } from '../../src/main/records'
import { join } from 'node:path'

const payload = (text:string):Payload => ({type:'text',text,title:null,url:null,html:null,rtf:null,blobHash:null})
const migration = join(process.cwd(),'database','schema.sql')
describe('SQLite record lifecycle',() => {
  it('preserves equal-timestamp order and limit boundaries for both history sort directions',() => {
    const db = openDatabase(':memory:',migration)
    try {
      let now = 100_000_000
      const store = new Records(db,() => now)
      const first = store.capture(payload('Shared first'),'first',30)
      const second = store.capture(payload('Shared second'),'second',30)
      now++
      const newest = store.capture(payload('Shared newest'),'newest',30)
      for (const search of ['', 'Shared']) {
        expect(store.list({scope:'history',search,offset:1},true,1).map(row => row.id)).toEqual([second])
        expect(store.list({scope:'history',search,offset:0,oldest:true},true).map(row => row.id)).toEqual([second,first,newest])
      }
      expect(store.list({scope:'history',search:'',offset:0},true).map(row => row.id)).toEqual([newest,second,first])
      expect(db.pragma('integrity_check',{simple:true})).toBe('ok')
    } finally { db.close() }
  })
  it('groups immediate repeats, preserves older repeats, and keeps counts out of summaries',() => {
    const db = openDatabase(':memory:',migration)
    try {
      let now=100_000_000
      const store=new Records(db,() => now++)
      const a=store.capture(payload('A'),'A',30)
      expect(store.capture(payload('A'),'A',30)).toBe(a)
      store.capture(payload('B'),'B',30)
      store.capture(payload('C'),'C',30)
      expect(store.capture(payload('A'),'A',30)).not.toBe(a)
      expect(db.prepare('SELECT consecutive_copy_count AS count FROM clipboard_history WHERE id=?').get(a)).toEqual({count:2})
      const rows=store.list({scope:'history',search:'',offset:0},true)
      expect(rows.map(row=>row.preview)).toEqual(['A','C','B','A'])
      expect(rows[0]).not.toHaveProperty('consecutiveCopyCount')
      store.interrupt()
      expect(store.capture(payload('A'),'A',30)).not.toBe(rows[0]?.id)
    } finally {db.close()}
  })
  it('overwrites neither library content nor original categories during duplication, expiry and restore',() => {
    const db=openDatabase(':memory:',migration)
    try {
      let now=100_000_000
      const store=new Records(db,() => now)
      const root=store.createCategory('One',null)
      const other=store.createCategory('Other',null)
      store.reorderCategory(other,'previous')
      expect(store.categories().filter(category => category.parentId === null).map(category => category.id)).toEqual([other,root])
      const child=store.createCategory('Two',root)
      expect(() => store.updateCategory(root,child,'One')).toThrow('CATEGORY_CYCLE')
      const history=store.capture(payload('Carry this'),'carry',30)
      const source=store.insertItem(store.get('history',history),child)
      const copy=store.duplicateCategory(root,null)
      expect(copy).not.toBe(root)
      const duplicateChild=store.categories().find(category=>category.parentId===copy)!
      const rows=store.list({scope:'library',search:'Carry',category:duplicateChild.id,offset:0},true)
      expect(rows).toHaveLength(1)
      const independent=rows[0]!.id
      store.updateItem(independent,'Copy','Changed')
      expect(store.get('library',source).text).toBe('Carry this')
      store.trash('category',[root],30)
      expect(() => store.get('library',source)).toThrow('ITEM_NOT_FOUND')
      store.restoreTrash(store.listTrash()[0]!.id)
      now+=31*86_400_000
      store.expire(30,30)
      expect(() => store.get('history',history)).toThrow('ITEM_NOT_FOUND')
      expect(store.get('library',source).text).toBe('Carry this')
      expect(store.get('library',independent).text).toBe('Changed')
      expect(() => store.applyBulk([source,'missing'],'favorite')).toThrow('ITEM_NOT_FOUND')
      expect(store.list({scope:'library',search:'',favorite:true,offset:0},true)).toEqual([])
    } finally {db.close()}
  })
})
