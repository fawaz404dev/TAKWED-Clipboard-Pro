import { useDeferredValue, useRef, useState, type KeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clipboard, Folder, Search } from 'lucide-react'
import type { RecordSummary } from '../shared/model'
import { type Message, useText } from './i18n'
import { Button, Empty, Sheet, readResult, useAction } from './ui'
import { SearchField } from './toolbar'

export default function CommandPalette({close,openCategory}:{close:()=>void;openCategory:(id:string)=>void}) {
  const t=useText()
  const {run,busy}=useAction()
  const [input,setInput]=useState('')
  const search=useDeferredValue(input.trim())
  const fresh=input.trim()===search
  const results=useRef<HTMLDivElement>(null)
  const searchbox=useRef<HTMLInputElement>(null)
  const categories=useQuery({queryKey:['categories'],enabled:!!search,
    queryFn:async () => readResult(await window.takwed.categories())})
  const matches=useQuery({
    queryKey:['workspace-search',search],enabled:!!search,
    queryFn:async () => {
      const [history,library]=await Promise.all([
        window.takwed.list({scope:'history',search,offset:0}),
        window.takwed.list({scope:'library',search,offset:0}),
      ])
      return {
        history:readResult(history).items.slice(0,12),library:readResult(library).items.slice(0,12),
      }
    },
  })
  const group=(title:Message,rows:RecordSummary[],scope:'history'|'library') => rows.length > 0 &&
    <div className="palette-group"><h2>{t(title)}</h2>
      {rows.map(row => <Button key={row.id} icon={Clipboard} disabled={busy} onClick={() => void run(() =>
        window.takwed.useRecord({scope,id:row.id,mode:'copy'}),'copied').then(result => {if(result.ok) close()})}>
        <bdi>{row.title || row.preview || t(row.type)}</bdi>
      </Button>)}
    </div>
  const data=matches.data
  const folders=categories.data?.filter(category => category.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())).slice(0,12) ?? []
  function keys(event:KeyboardEvent) {
    if (!fresh || event.nativeEvent.isComposing || !['ArrowDown','ArrowUp','Home','End','Enter'].includes(event.key)) return
    const buttons=[...results.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []]
    if (!buttons.length) return
    const fromInput=event.target===searchbox.current
    if (fromInput && ['Home','End'].includes(event.key)) return
    if (event.key==='Enter') {
      if (fromInput && buttons.length===1) {event.preventDefault();buttons[0]?.click()}
      return
    }
    const current=buttons.findIndex(button => button===document.activeElement)
    const next=event.key==='Home' ? 0 : event.key==='End' ? buttons.length-1
      : event.key==='ArrowUp' ? (current<=0 ? buttons.length-1 : current-1) : (current+1)%buttons.length
    event.preventDefault()
    buttons[next]?.focus()
  }
  return <Sheet title="globalSearch" description="globalHint" close={close} busy={busy}>
    <SearchField inputRef={searchbox} autoFocus value={input} placeholder={t('searchWorkspace')} label={t('globalSearch')}
      maxLength={280} onChange={setInput} onKeyDown={keys}/>
    {input.trim() && (!fresh || matches.isPending || categories.isPending ? <p className="list-state" role="status">{t('loading')}</p>
      : matches.isError || categories.isError ? <p className="list-state" role="alert">{t('unavailable')}</p>
      : !data || !(data.history.length + data.library.length + folders.length)
        ? <Empty icon={Search} title="noResults" body="noResultsBody"/>
        : <div className="palette-results" ref={results} onKeyDown={keys}>
          {group('resultsHistory',data.history,'history')}
          {group('resultsLibrary',data.library,'library')}
          {!!folders.length && <div className="palette-group"><h2>{t('resultsCategories')}</h2>
            {folders.map(category => <Button key={category.id} icon={Folder} disabled={busy} onClick={() => {openCategory(category.id);close()}}>
              <bdi>{category.name}</bdi>
            </Button>)}</div>}
        </div>)}
  </Sheet>
}
