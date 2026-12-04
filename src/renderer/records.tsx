import { useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Archive, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Clipboard, Code2, Copy, FileText, Folder, FolderPlus, Image, Layers2, Link, Pencil, Pin, Plus, RotateCcw, Star, Trash2, User } from 'lucide-react'
import type { Category, RecordSummary } from '../shared/model'
import { categoryColors as colorChoices, categoryIcons as iconChoices, recordEditLimit, recordPageSize } from '../shared/model'
import type { RouteInput } from '../shared/api'
import { ActionError, Button, Confirm, DateValue, Empty, Heading, Sheet, readResult, useAction, type ActionOutcome } from './ui'
import { type Message, useText } from './i18n'
import { RecordMenu } from './record-menu'
import { FilterSelect, NativeSelect, SearchField, type FilterOption } from './toolbar'

type Scope = 'history' | 'library'
type PopupList = { generation:number; onManual:()=>void }
type Kind = RecordSummary['type']
const icons = { text:FileText, link:Link, code:Code2, image:Image, username:User }
const types: Kind[] = ['text','link','code','image','username']
const libraryDrag = 'application/x-takwed-library-ids'
const categoryIcons = {folder:Folder,archive:Archive,star:Star,image:Image}
const categoryColors = {
  'brand.primary':'colorBlue','brand.violet':'colorViolet','brand.emerald':'colorGreen','brand.orange':'colorOrange',
} as const

export type RecordFilters = {search:string;type:Kind|'';oldest:boolean;category:string}
export const defaultRecordFilters:RecordFilters = {search:'',type:'',oldest:false,category:'*'}

function RecordThumbnail({ src }: { src:string }) {
  const t = useText()
  const [broken,setBroken] = useState(false)
  return broken ? <span className="record-icon" title={t('unavailable')}><Image size={20} aria-hidden="true"/></span>
    : <img className="record-image" src={src+'?thumb=1'} alt={t('image')} loading="lazy" onError={() => setBroken(true)}/>
}

function categoryPaths(categories:Category[]) {
  const byId=new Map(categories.map(row => [row.id,row]))
  const labels=new Map<string,string>()
  for (const row of categories) {
    const path:Category[]=[]
    const seen=new Set<string>()
    let current:Category|undefined=row
    while (current && !labels.has(current.id) && !seen.has(current.id)) {
      seen.add(current.id)
      path.push(current)
      current=current.parentId ? byId.get(current.parentId) : undefined
    }
    let label=current ? labels.get(current.id) ?? '' : ''
    for (const entry of path.reverse()) {
      label=label ? `${label} / ${entry.name}` : entry.name
      labels.set(entry.id,label)
    }
  }
  return labels
}

function subtreeIds(categories:Category[],root:string) {
  const children=new Map<string,Category[]>()
  for (const row of categories) {
    if (!row.parentId) continue
    const current=children.get(row.parentId)
    if (current) current.push(row)
    else children.set(row.parentId,[row])
  }
  const result=new Set<string>()
  const pending=[root]
  while (pending.length) {
    const id=pending.pop()!
    if (result.has(id)) continue
    result.add(id)
    for (const child of children.get(id) ?? []) pending.push(child.id)
  }
  return result
}

function CategoryInput({ categories,paths,value,set,label='category' }: {
  categories: Category[]; paths:ReadonlyMap<string,string>; value:string; set:(value:string)=>void; label?:Message
}) {
  const t = useText()
  return <NativeSelect aria-label={t(label)} value={value} onChange={event => set(event.target.value)}>
    <option value="">{t('uncategorized')}</option>
    {categories.map(row => <option key={row.id} value={row.id}>{paths.get(row.id) ?? row.name}</option>)}
  </NativeSelect>
}

type Task = 'save' | 'newItem' | 'edit' | 'duplicate' | 'bulkDuplicate' | 'move' | 'newCategory' | 'editCategory' | 'duplicateCategory' | 'quickEdit' | 'details'
type DialogState = { task: Task; row?: RecordSummary; ids?: string[]; category?: Category }
const taskTitles: Record<Task,Message> = {
  save:'saveToLibrary',newItem:'newItem',edit:'edit',duplicate:'duplicate',bulkDuplicate:'duplicate',move:'move',newCategory:'newCategory',
  editCategory:'editCategory',duplicateCategory:'duplicateCategory',quickEdit:'quickEdit',details:'details',
}

function EditRecord({ state, scope, category, categories, paths, close, popup }: {
  state: DialogState; scope: Scope; category: string; categories: Category[]; paths:ReadonlyMap<string,string>; close: () => void; popup?:PopupList
}) {
  const t = useText()
  const actions = useAction()
  const {task,row} = state
  const needsContent = !!row && ['edit','quickEdit','details'].includes(task)
  const detail = useQuery({
    queryKey:['detail',scope,row?.id],
    enabled:needsContent,
    queryFn:async () => readResult(await window.takwed.detail({scope,id:row!.id})),
  })
  const [title,setTitle] = useState(state.category?.name ?? row?.title ?? '')
  const [destination,setDestination] = useState(state.category ? state.category.parentId ?? '' : category === '*' ? '' : category)
  const [content,setContent] = useState<string>()
  const [kind,setKind] = useState<Exclude<Kind,'image'>>('text')
  const [comment,setComment] = useState(state.category?.description ?? '')
  const [color,setColor] = useState<Category['color']>(state.category?.color ?? 'brand.primary')
  const [icon,setIcon] = useState<Category['icon']>(state.category?.icon ?? 'folder')
  const value = content ?? detail.data?.text ?? ''
  const showText = ['newItem','edit','quickEdit','details'].includes(task) && row?.type !== 'image'
  const destinationInput = ['save','newItem','duplicate','bulkDuplicate','move','newCategory','editCategory','duplicateCategory'].includes(task)
  const excluded=state.category && (task==='editCategory' ? subtreeIds(categories,state.category.id) : new Set([state.category.id]))
  const allowedCategories=excluded ? categories.filter(entry => !excluded.has(entry.id)) : categories

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const category = destination || null
    let result
    if (task === 'save' && row) result = await actions.run(() => window.takwed.saveRecord({
      id:row.id,category,title:title.trim() || undefined,generation:popup?.generation,
    }),'saved')
    if (task === 'newItem') result = await actions.run(() => window.takwed.createItem({title,value,type:kind,category}),'saved')
    if (task === 'edit' && row) result = await actions.run(() => window.takwed.editItem({id:row.id,title,value:content}),'saved')
    if (task === 'duplicate' && row) result = await actions.run(() => window.takwed.duplicateItem({id:row.id,category,generation:popup?.generation}),'saved')
    if (task === 'bulkDuplicate' && state.ids) result = await actions.run(() =>
      window.takwed.bulkLibrary({ids:state.ids!,category,operation:'duplicate'}),'saved')
    if (task === 'move') result = await actions.run(() => window.takwed.moveItems({ids:state.ids ?? [],category,generation:popup?.generation}),'saved')
    if (task === 'newCategory') result = await actions.run(() =>
      window.takwed.createCategory({name:title,parent:category,description:comment,color,icon}),'saved')
    if (task === 'editCategory' && state.category) result = await actions.run(() => window.takwed.updateCategory({
      id:state.category!.id,name:title,parent:category,description:comment,color,icon,
    }),'saved')
    if (task === 'duplicateCategory' && state.category) result = await actions.run(() => window.takwed.duplicateCategory({id:state.category!.id,parent:category}),'saved')
    if (task === 'quickEdit' && row) {
      const temporary = await actions.run(() => window.takwed.useRecord({scope,id:row.id,mode:'paste',edit:value,generation:popup?.generation}))
      if (temporary.ok && temporary.data === 'manual') popup?.onManual()
      result = temporary
    }
    if (result?.ok) close()
  }
  return <Sheet title={taskTitles[task]} close={close} busy={actions.busy} description={task==='quickEdit' ? 'quickEditTemporary' : undefined}>
    <form className="form" onSubmit={event => void submit(event)}>
      {['save','newItem','edit','newCategory','editCategory'].includes(task) && <label>
        {t(task === 'newCategory' || task === 'editCategory' ? 'categoryName' : 'title')}
        <input dir="auto" value={title} onChange={event => setTitle(event.target.value)} maxLength={160} required={task!=='save'}/>
      </label>}
      {task === 'newItem' && <label>{t('itemType')}
        <NativeSelect value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
          {types.filter(type => type !== 'image').map(type => <option key={type} value={type}>{t(type)}</option>)}
        </NativeSelect>
      </label>}
      {destinationInput && <label>{t(task.endsWith('Category') ? 'parentCategory' : 'category')}
        <CategoryInput categories={allowedCategories} paths={paths}
          label={task.endsWith('Category') ? 'parentCategory' : 'category'} value={destination} set={setDestination} />
      </label>}
      {(task === 'newCategory' || task === 'editCategory') && <>
        <label>{t('description')}<textarea dir="auto" value={comment} maxLength={280} rows={2}
          onChange={event => setComment(event.target.value)}/></label>
        <label>{t('color')}<NativeSelect value={color} onChange={event => setColor(event.target.value as Category['color'])}>
          {colorChoices.map(value => <option key={value} value={value}>{t(categoryColors[value])}</option>)}
        </NativeSelect></label>
        <label>{t('icon')}<NativeSelect value={icon} onChange={event => setIcon(event.target.value as Category['icon'])}>
          {iconChoices.map(value => <option key={value} value={value}>{t(value === 'folder' ? 'category' :
            value === 'archive' ? 'backups' : value === 'star' ? 'favorites' : 'image')}</option>)}
        </NativeSelect></label>
      </>}
      {detail.isError && <p role="alert">{t('unavailable')}</p>}
      {showText && <label>{t('content')}<textarea dir={row?.type === 'link' || row?.type === 'code' || kind === 'link' || kind === 'code' ? 'ltr' : 'auto'}
        value={value} readOnly={task === 'details' || detail.data?.truncated} disabled={detail.isLoading} maxLength={recordEditLimit}
        onChange={event => setContent(event.target.value)} rows={7} required={task === 'newItem'} /></label>}
      {detail.data?.truncated && <p className="muted">{t('recordExcerpt')}</p>}
      {task === 'details' && row?.image && <img className="detail-image" alt={t('image')} src={row.image} />}
      <ActionError messageKey={actions.error}/>
      <div className="dialog-actions"><Button disabled={actions.busy} onClick={close}>{t(task === 'details' ? 'close' : 'cancel')}</Button>
        {row && (task === 'details' || detail.data?.truncated) && <Button icon={Copy} disabled={actions.busy}
          onClick={() => void actions.run(() => window.takwed.useRecord({scope,id:row.id,mode:'copy',generation:popup?.generation}),'copied')}>{t('copy')}</Button>}
        {task==='details' && row?.type==='link' && <Button icon={Link} disabled={actions.busy}
          onClick={() => void actions.run(() => window.takwed.openRecordLink({scope,id:row.id}))}>{t('openLink')}</Button>}
        {task !== 'details' && <Button className="primary" type="submit" disabled={actions.busy || detail.isLoading || detail.isError || (task==='quickEdit' && detail.data?.truncated)}>
          {t(actions.busy ? 'working' : task === 'quickEdit' ? 'paste' : task === 'move' ? 'move' : 'save')}
        </Button>}
      </div>
    </form>
  </Sheet>
}

export function RecordList({ scope, favorite = false, pinned = false, popup, defaultCategory = '*', sharedFilters }: {
  scope: Scope; favorite?: boolean; pinned?: boolean; popup?: PopupList; defaultCategory?: string
  sharedFilters?:{value:RecordFilters;onChange:(next:RecordFilters)=>void}
}) {
  const t = useText()
  const actions = useAction()
  const isPopup = Boolean(popup)
  const [localFilters,setLocalFilters] = useState<RecordFilters>({...defaultRecordFilters,category:defaultCategory})
  const filters=sharedFilters?.value ?? localFilters
  const setFilters=sharedFilters?.onChange ?? setLocalFilters
  const {search,type,oldest,category} = filters
  const searchField=useRef<HTMLInputElement>(null)
  const term=useDeferredValue(search)
  const [offset,setOffset] = useState(0)
  const [activeId,setActiveId] = useState<string>()
  const [selected,select] = useState<string[]>([])
  const [dialog,setDialog] = useState<DialogState>()
  const [confirm,setConfirm] = useState<{title:Message;description:Message;action:()=>Promise<ActionOutcome|void>}>()
  const fromHistory = scope === 'history'
  const cats = useQuery({queryKey:['categories'],enabled:!fromHistory || dialog?.task === 'save',
    queryFn:async () => readResult(await window.takwed.categories())})
  const categories = useMemo(() => cats.data ?? [],[cats.data])
  const paths = useMemo(() => categoryPaths(categories),[categories])
  const currentCategory = categories.find(row => row.id === category)
  const siblings = categories.filter(row => row.parentId === currentCategory?.parentId)
  const siblingIndex = siblings.findIndex(row => row.id === category)
  const query: RouteInput<'records:list'> = {scope,search:term,type:type || undefined,oldest,offset,favorite,pinned,category:
    !fromHistory && category !== '*' ? category || null : undefined}
  const items = useQuery({queryKey:['records',query],queryFn:async () => readResult(await window.takwed.list(query))})
  const data = term===search ? items.data?.items ?? [] : []
  const active = activeId === undefined ? data[0] : data.find(row => row.id===activeId)
  const selection=data.filter(row => selected.includes(row.id)).map(row => row.id)
  useEffect(() => {
    if (items.data?.items.length===0 && offset>0) setOffset(Math.max(0,offset-recordPageSize))
  },[items.data,offset])
  useEffect(() => {
    if (!cats.isSuccess || category === '*' || !category || currentCategory) return
    setFilters({...filters,category:'*'})
    setOffset(0)
    setActiveId(undefined)
    select([])
  },[cats.isSuccess,category,currentCategory,filters,setFilters])

  const resetPage = () => { setOffset(0); setActiveId(undefined); select([]) }
  const updateFilters = (patch:Partial<RecordFilters>) => { setFilters({...filters,...patch}); resetPage() }
  const copy = async (row:RecordSummary,mode:'copy' | 'paste' | 'plain' = 'copy') => {
    const result = await actions.run(() => window.takwed.useRecord({scope,id:row.id,mode,generation:popup?.generation}),
      mode === 'copy' ? 'copied' : undefined)
    if (result.ok && result.data === 'manual') popup?.onManual()
  }
  const remove = (ids: string[] | null) => {
    setConfirm({
      title:ids === null ? 'clearHistory' : 'delete',
      description:fromHistory ? ids ? 'deleteHistoryPrompt' : 'clearHistoryPrompt' : 'trashItemsPrompt',
      action:async () => {
        const result=popup && ids?.[0]
          ? await actions.run(() => window.takwed.popupDelete({scope,id:ids[0]!,confirmed:true,generation:popup.generation}),'done')
          : fromHistory ? await actions.run(() => window.takwed.removeHistory({ids,confirmed:true}),'done')
          : ids ? await actions.run(() => window.takwed.trash({type:'library_item',ids,confirmed:true}),'done') : undefined
        if (result?.ok) select([])
        return result
      },
    })
  }
  const toggle = (id:string) => select(current => current.includes(id) ? current.filter(key => key !== id) : [...current,id])
  const invert = () => select(data.filter(row => !selected.includes(row.id)).map(row => row.id))
  const onKeyDown = (event: KeyboardEvent) => {
    if (!popup || event.defaultPrevented || event.nativeEvent.isComposing || dialog || confirm || actions.busy) return
    const inSearch = event.target instanceof HTMLInputElement && event.target.type === 'search'
    const inRow = event.target instanceof HTMLButtonElement && event.target.classList.contains('record-body')
    if (!inSearch && !inRow) return
    if (active && (event.key==='ContextMenu' || (event.shiftKey && event.key==='F10'))) {
      event.preventDefault()
      document.getElementById(active.id)?.querySelector<HTMLButtonElement>('[aria-haspopup=menu]')?.click()
      return
    }
    if (data.length && (['ArrowDown','ArrowUp','PageDown','PageUp'].includes(event.key) ||
      (inRow && ['Home','End'].includes(event.key)))) {
      event.preventDefault()
      const index=active ? data.indexOf(active) : -1
      const step = event.key.startsWith('Page') ? 5 : 1
      const jump = event.key === 'Home' ? 0 : event.key === 'End' ? data.length-1 : index+(event.key.endsWith('Down') ? step : -step)
      const next=data[Math.max(0,Math.min(data.length-1,jump))]!
      setActiveId(next.id)
      const record = document.getElementById(next.id)
      record?.scrollIntoView({block:'nearest'})
      if (inRow) record?.querySelector<HTMLButtonElement>('.record-body')?.focus({preventScroll:true})
    } else if (inSearch && event.key === 'Enter' && active && !items.isFetching && !event.repeat) {
      event.preventDefault()
      if (event.shiftKey && active.type === 'image') return
      void copy(active,event.shiftKey ? 'plain' : 'paste')
    }
  }
  const filtered=Boolean(search || type || (!fromHistory && category !== '*'))
  const filtersActive=Boolean(type || oldest || (!fromHistory && category !== '*'))
  const empty = filtered ? 'noResults' : fromHistory ? 'emptyHistory' : favorite ? 'emptyFavorites' : pinned ? 'emptyPinned' : 'emptyLibrary'
  const emptyBody = filtered ? 'noResultsBody' : fromHistory ? 'emptyHistoryBody' : favorite ? 'emptyFavoritesBody' :
    pinned ? 'emptyPinnedBody' : 'emptyLibraryBody'
  const typeOptions:FilterOption<Kind|''>[] = [
    {value:'',label:t('allTypes'),icon:Layers2},...types.map(value => ({value,label:t(value),icon:icons[value]})),
  ]
  const allCategories=t('allCategories')
  const uncategorized=t('uncategorized')
  const categoryOptions=useMemo<FilterOption<string>[]>(() => [
    {value:'*',label:allCategories,icon:Folder},{value:'',label:uncategorized,icon:Folder},
    ...categories.map(entry => ({value:entry.id,label:paths.get(entry.id) ?? entry.name,
      searchLabel:entry.name,icon:categoryIcons[entry.icon] ?? Folder})),
  ],[allCategories,uncategorized,categories,paths])
  const folderSearch = term.trim().toLocaleLowerCase()
  const popupFolders = isPopup && !fromHistory && !favorite && !pinned ? categories.filter(entry => folderSearch
    ? paths.get(entry.id)?.toLocaleLowerCase().includes(folderSearch)
    : entry.parentId === (currentCategory?.id ?? null)) : []
  return <section className={popup ? 'record-workspace popup-records' : 'record-workspace'} onKeyDown={onKeyDown}>
    {!popup && <Heading title={fromHistory ? 'history' : favorite ? 'favorites' : 'library'}
      description={fromHistory ? 'historyIntro' : favorite ? 'favoriteIntro' : 'libraryIntro'}>
      {fromHistory ? <Button icon={Trash2} onClick={() => remove(null)} disabled={!data.length && !search && !type}>{t('clearHistory')}</Button>
      : <>
        <Button icon={FolderPlus} onClick={() => setDialog({task:'newCategory'})}>{t('newCategory')}</Button>
        <Button icon={Plus} className="primary" onClick={() => setDialog({task:'newItem'})}>{t('newItem')}</Button>
      </>}
    </Heading>}
    <div className="record-toolbar">
      <div className="toolbar-grid" data-library={!fromHistory || undefined} data-popup={isPopup || undefined}>
        <SearchField inputRef={searchField} label={t(fromHistory ? 'search' : 'searchLibrary')} autoFocus={isPopup} value={search} maxLength={280}
          onChange={value => updateFilters({search:value})}/>
        <div className="toolbar-filters" role="group" aria-label={t('listFilters')}>
          {!fromHistory && <div className="toolbar-navigation">
            {popup && category !== '*' && <Button icon={ChevronLeft} className="toolbar-action directional" aria-label={t('parentCategory')}
              title={t('parentCategory')} onClick={() => updateFilters({category:currentCategory?.parentId ?? '*'})}/>}
            <FilterSelect label={t('category')} icon={Folder} options={categoryOptions} value={category} active={category !== '*'}
              onChange={value => updateFilters({category:value})}/>
          </div>}
          <FilterSelect label={t('itemType')} icon={Layers2} options={typeOptions} value={type} active={!!type}
            onChange={value => updateFilters({type:value})}/>
          {!popup && <FilterSelect label={t('sortOrder')} icon={oldest ? ArrowUp : ArrowDown} value={oldest ? 'oldest' : 'newest'}
            active={oldest} options={[
              {value:'newest',label:t('newest'),icon:ArrowDown},{value:'oldest',label:t('oldest'),icon:ArrowUp},
            ]} onChange={value => updateFilters({oldest:value === 'oldest'})}/>}
          {filtersActive && <Button className="toolbar-action" icon={RotateCcw} title={t('clearFilter')}
            aria-label={t('clearFilter')} onClick={() => {
              updateFilters({category:'*',type:'',oldest:false})
              searchField.current?.focus()
            }}/>}
        </div>
      </div>
      {currentCategory && !popup && <div className="toolbar-actions" role="group" aria-label={t('category')}>
        <Button className="toolbar-action" icon={Pencil} onClick={() => setDialog({task:'editCategory',category:currentCategory})}>{t('editCategory')}</Button>
        <Button className="toolbar-action" icon={Copy} onClick={() => setDialog({task:'duplicateCategory',category:currentCategory})}>{t('duplicateCategory')}</Button>
        <Button className="toolbar-action" icon={ArrowUp} aria-label={t('moveEarlier')} title={t('moveEarlier')} disabled={siblingIndex <= 0}
          onClick={() => void actions.run(() => window.takwed.reorderCategory({id:category,direction:'previous'}),'saved')}/>
        <Button className="toolbar-action" icon={ArrowDown} aria-label={t('moveLater')} title={t('moveLater')} disabled={siblingIndex === siblings.length-1}
          onClick={() => void actions.run(() => window.takwed.reorderCategory({id:category,direction:'next'}),'saved')}/>
        <Button className="toolbar-action" icon={Trash2} onClick={() => setConfirm({title:'deleteCategory',description:'categoryDeleteBody',action:async () => {
          const result = await actions.run(() => window.takwed.trash({type:'category',ids:[currentCategory.id],confirmed:true}),'done')
          if (result.ok) updateFilters({category:'*'})
          return result
        }})}>{t('deleteCategory')}</Button>
      </div>}
    </div>
    {popup && !fromHistory && !favorite && !pinned && <div className="popup-folders" aria-label={t('categories')} role="group">
      {popupFolders.map(entry =>
        <Button key={entry.id} icon={categoryIcons[entry.icon]} className={'category-'+entry.color.split('.').at(-1)}
          title={paths.get(entry.id)} onClick={() => updateFilters({category:entry.id,search:''})}>
          <bdi>{folderSearch ? paths.get(entry.id) : entry.name}</bdi></Button>)}
    </div>}
    {!fromHistory && !popup && categories.length > 0 && <div className="category-rail" role="group" aria-label={t('categories')}>
      {categories.map(entry => <Button key={entry.id} icon={categoryIcons[entry.icon] ?? Folder}
        className={'category-' + entry.color.split('.').at(-1)}
        title={[paths.get(entry.id) ?? entry.name,entry.description].filter(Boolean).join('\n')} aria-pressed={entry.id === category}
        onClick={() => updateFilters({category:entry.id})}
        onDragOver={event => {
          if (event.dataTransfer.types.includes(libraryDrag)) {event.preventDefault();event.dataTransfer.dropEffect='move'}
        }}
        onDrop={event => {
          if (!event.dataTransfer.types.includes(libraryDrag)) return
          event.preventDefault()
          const ids=event.dataTransfer.getData(libraryDrag).split(',').filter(id => /^[0-9a-f-]{36}$/.test(id)).slice(0,200)
          if (ids.length) void actions.run(() => window.takwed.moveItems({ids,category:entry.id}),'saved').then(result => {if (result.ok) resetPage()})
        }}><bdi>{paths.get(entry.id) ?? entry.name}</bdi></Button>)}
    </div>}
    {!popup && !!data.length && <div className="bulk-bar toolbar-actions">
      <Button onClick={() => select(selection.length === data.length ? [] : data.map(item => item.id))}>
        {t(selection.length === data.length ? 'clearSelection' : 'selectAll')}
      </Button>
      {!!selection.length && <>
        <span>{t('selected',{count:selection.length})}</span>
        <Button onClick={invert}>{t('invertSelection')}</Button>
        {!fromHistory && <Button icon={Folder} onClick={() => setDialog({task:'move',ids:selection})}>{t('move')}</Button>}
        {!fromHistory && <>
          <Button icon={Copy} onClick={() => setDialog({task:'bulkDuplicate',ids:selection})}>{t('duplicate')}</Button>
          <Button icon={Star} onClick={() => void actions.run(() =>
            window.takwed.bulkLibrary({ids:selection,operation:favorite ? 'unfavorite':'favorite'}),'saved')
            .then(result => {if(result.ok) select([])})}>{t(favorite ? 'unstar':'star')}</Button>
        </>}
        <Button icon={Trash2} onClick={() => remove(selection)}>{t('delete')}</Button>
      </>}
    </div>}
    <div className="record-list" role="region" aria-label={t(fromHistory ? 'history' : 'library')}>
      {popup && <span className="sr-only" aria-live="polite">{activeId && active ? active.title || active.preview.slice(0,120) || t(active.type) : ''}</span>}
      {items.isPending || term!==search ? <div className="record-loading" role="status">
        <span className="sr-only">{t('loading')}</span>
        <span aria-hidden="true"/><span aria-hidden="true"/><span aria-hidden="true"/>
      </div>
      : items.isError ? <div className="list-state"><p role="alert">{t('unavailable')}</p>
        <Button disabled={items.isFetching} onClick={() => void items.refetch()}>{t('retry')}</Button></div>
      : !data.length ? <Empty icon={fromHistory ? Clipboard : Archive} title={empty} body={emptyBody} />
      : data.map(row => {
        const Icon = icons[row.type]
        return <article id={row.id} key={row.id} className={'record ' + (popup && active?.id === row.id ? 'current' : '')}
          draggable={!fromHistory && !popup} onContextMenu={event => {
            event.preventDefault()
            event.currentTarget.querySelector<HTMLButtonElement>('[aria-haspopup=menu]')?.click()
          }} onDragStart={event => {
            if (fromHistory || popup) return
            event.dataTransfer.effectAllowed='move'
            event.dataTransfer.setData(libraryDrag,(selection.includes(row.id) ? selection : [row.id]).join(','))
          }}>
          {!popup && <input type="checkbox" checked={selected.includes(row.id)} onChange={() => toggle(row.id)}
            aria-label={t('select') + ' ' + (row.title || row.preview.slice(0,30) || t(row.type))} />}
          {row.image ? <RecordThumbnail key={row.image} src={row.image}/>
            : <span className={'record-icon icon-' + row.type}><Icon size={20} aria-hidden="true"/></span>}
          <button type="button" className="record-body" disabled={actions.busy} aria-current={popup && active?.id===row.id || undefined}
            onFocus={() => {if (popup) setActiveId(row.id)}}
            onClick={() => popup ? void copy(row,'paste') : setDialog({task:'details',row})}>
            <span className="record-title" dir={row.title || (row.type !== 'code' && row.type !== 'link') ? 'auto' : 'ltr'}>{row.title || row.preview || t(row.type)}</span>
            {row.title && row.preview && <span className="record-preview" dir={row.type === 'code' || row.type === 'link' ? 'ltr' : 'auto'}>{row.preview}</span>}
            <span className="record-meta">{row.pinned && <Pin size={12} aria-label={t('pinnedItems')}/>}
              {t(row.type)} <span aria-hidden="true">·</span> <DateValue value={row.timestamp}/>
              {row.source && <> <span aria-hidden="true">·</span> <bdi dir="ltr">{row.source}</bdi></>}</span>
          </button>
          {!fromHistory && <Button className={row.favorite ? 'selected-icon' : ''} icon={Star} disabled={actions.busy}
            aria-label={t(row.favorite ? 'unstar' : 'star')} title={t(row.favorite ? 'unstar' : 'star')}
            aria-pressed={row.favorite} onClick={() => void actions.run(() => window.takwed.flagItem({id:row.id,flag:'favorite',value:!row.favorite,generation:popup?.generation}))}/>}
          <Button icon={Copy} disabled={actions.busy} aria-label={t('copy')} title={t('copy')} onClick={() => void copy(row)}/>
          <RecordMenu disabled={actions.busy}>
            <Button role="menuitem" tabIndex={-1} onClick={() => setDialog({task:'details',row})}>{t('details')}</Button>
            {fromHistory && <Button role="menuitem" tabIndex={-1} onClick={() => setDialog({task:'save',row})}>{t('saveToLibrary')}</Button>}
            {popup && row.type !== 'image' && <>
              <Button role="menuitem" tabIndex={-1} onClick={() => void copy(row,'plain')}>{t('pastePlain')}</Button>
              <Button role="menuitem" tabIndex={-1} onClick={() => setDialog({task:'quickEdit',row})}>{t('quickEdit')}</Button>
            </>}
            {!fromHistory && !popup && <Button role="menuitem" tabIndex={-1} onClick={() => setDialog({task:'edit',row})}>{t('edit')}</Button>}
            {!fromHistory && <>
              <Button role="menuitem" tabIndex={-1} onClick={() => setDialog({task:'duplicate',row})}>{t('duplicate')}</Button>
              <Button role="menuitem" tabIndex={-1} onClick={() => setDialog({task:'move',ids:[row.id]})}>{t('move')}</Button>
            </>}
            {!fromHistory && <Button role="menuitem" tabIndex={-1} icon={Pin} onClick={() => void actions.run(() => window.takwed.flagItem({id:row.id,flag:'pinned',value:!row.pinned,generation:popup?.generation}))}>
                {t(row.pinned ? 'unpinItem' : 'pinItem')}
              </Button>}
            <Button role="menuitem" tabIndex={-1} className="subtle-danger" onClick={() => remove([row.id])}>{t('delete')}</Button>
          </RecordMenu>
        </article>
      })}
    </div>
    {(offset > 0 || items.data?.hasMore) && <div className="pagination">
      <Button icon={ChevronLeft} className="directional" disabled={offset === 0} onClick={() => {setOffset(Math.max(0,offset-recordPageSize));setActiveId(undefined);select([])}}>{t('previous')}</Button>
      <Button icon={ChevronRight} className="directional" disabled={!items.data?.hasMore} onClick={() => {setOffset(offset+recordPageSize);setActiveId(undefined);select([])}}>{t('next')}</Button>
    </div>}
    {dialog && <EditRecord state={dialog} scope={scope} category={category} categories={categories} paths={paths} close={() => setDialog(undefined)} popup={popup}/>}
    {confirm && <Confirm {...confirm} danger close={() => setConfirm(undefined)} />}
  </section>
}
