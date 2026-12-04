import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AppWindow, ClipboardPaste, ContactRound, Copy, FolderOpen, History, KeyRound, LockKeyhole, LockKeyholeOpen, Pin, Star, UserRound } from 'lucide-react'
import type { RouteOutput } from '../shared/api'
import type { Preferences } from '../shared/model'
import { useText } from './i18n'
import { RecordList } from './records'
import { SearchField } from './toolbar'
import { Button, Empty, PopupGeneration, Titlebar, readResult, useAction } from './ui'
import { VaultPinDialog } from './vault-forms'

const sources = [
  {key:'history',icon:History},
  {key:'library',icon:FolderOpen},
  {key:'favorites',icon:Star},
  {key:'pinnedItems',icon:Pin},
  {key:'protectedItems',icon:LockKeyhole},
] as const
type Source = (typeof sources)[number]['key']
type Opening = RouteOutput<'app:popupTarget'>
type Intent = { id:string; title:string; mode:'copy'|'paste'; field:'username'|'password' }

function ProtectedCard({row,busy,onActivate}:{
  row:RouteOutput<'popup:credentials'>[number];busy:boolean;onActivate:(intent:Intent) => void
}) {
  const t = useText()
  const titleId = 'protected-title-'+row.id
  return <article className="protected-card" aria-labelledby={titleId}>
    <header className="protected-card-header">
      <span className="protected-card-icon"><ContactRound size={16} aria-hidden="true"/></span>
      <h3 id={titleId} title={row.title}><bdi>{row.title}</bdi></h3>
    </header>
    <div className="protected-fields" role="group" aria-labelledby={titleId}>
      <div className="protected-field protected-username" role="group" aria-label={t('username')}
        title={row.hasUsername ? undefined : t('missingUsername')}>
        <Button className="protected-paste" icon={UserRound} disabled={busy || !row.hasUsername}
          aria-label={t('pasteUsername')} title={row.hasUsername ? t('pasteUsername') : t('missingUsername')}
          onClick={() => onActivate({...row,field:'username',mode:'paste'})}>
          <span>{t('username')}</span><ClipboardPaste className="protected-paste-icon" aria-hidden="true"/>
        </Button>
      </div>
      <div className="protected-field protected-password" role="group" aria-label={t('password')}>
        <Button className="protected-paste" icon={KeyRound} disabled={busy} aria-label={t('pastePassword')}
          title={t('pastePassword')} onClick={() => onActivate({...row,field:'password',mode:'paste'})}>
          <span>{t('password')}</span><ClipboardPaste className="protected-paste-icon" aria-hidden="true"/>
        </Button>
        <Button className="protected-copy" icon={Copy} disabled={busy} aria-label={t('copyPassword')} title={t('copyPassword')}
          onClick={() => onActivate({...row,field:'password',mode:'copy'})}/>
      </div>
    </div>
  </article>
}

function ProtectedRecords({ generation, onManual }: { generation:number; onManual:()=>void }) {
  const t = useText()
  const [search,setSearch] = useState('')
  const [pending,setPending] = useState<Intent>()
  const action = useAction()
  const vault = useQuery({queryKey:['vault'],queryFn:async () => readResult(await window.takwed.vaultState())})
  const credentials = useQuery({queryKey:['popup-credentials'],queryFn:async () => readResult(await window.takwed.popupCredentials())})
  const unlocked = Boolean(vault.data?.expiresAt && vault.data.expiresAt>Date.now())
  const VaultIcon = unlocked ? LockKeyholeOpen : LockKeyhole
  const rows = credentials.data?.filter(row => row.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) ?? []
  const use = ({id,mode,field}:Intent) => window.takwed.usePopupCredential({generation,id,mode,field})
  const activate = async (intent:Intent) => {
    if (intent.field === 'password' && !unlocked) {setPending(intent);return}
    const result = await action.run(() => use(intent),intent.mode === 'copy' ? 'copied' : undefined)
    if (intent.field === 'password' && !result.ok && result.messageKey === 'errors.VAULT_LOCKED') setPending(intent)
    if (result.ok && result.data === 'manual') onManual()
  }
  return <section className="popup-records popup-protected" aria-label={t('protectedItems')}>
    <SearchField autoFocus label={t('searchProtected')} maxLength={160} value={search} onChange={setSearch}/>
    {vault.data && <div className={'protected-state' + (unlocked ? ' unlocked' : '')} role="status">
      <VaultIcon size={14} aria-hidden="true"/><span>{t(unlocked ? 'unlocked' : 'locked')}</span>
    </div>}
    <div className="record-list protected-list" aria-busy={vault.isPending || credentials.isPending}>
      {vault.isError || credentials.isError ? <div className="list-state">
        <p role="alert">{t('unavailable')}</p>
        <Button onClick={() => void Promise.all([vault.refetch(),credentials.refetch()])}>{t('retry')}</Button>
      </div> : vault.isPending || credentials.isPending ? <p className="list-state" role="status">{t('loading')}</p>
        : !rows.length ? <Empty icon={LockKeyhole} title={search ? 'noResults' : 'emptyVault'} body={search ? 'noResultsBody' : 'emptyVaultBody'}/>
        : rows.map(row => <ProtectedCard key={row.id} row={row} busy={action.busy} onActivate={activate}/>)}
    </div>
    {pending && <VaultPinDialog mode="unlock" close={() => setPending(undefined)}
      intent={{title:pending.title,label:pending.mode === 'copy' ? 'copyPassword' : 'pastePassword'}}
      success={pending.mode === 'copy' ? 'copied' : undefined}
      request={async pin => {
        const authorization=await window.takwed.popupUnlock({pin,generation})
        return authorization.ok ? use(pending) : authorization
      }}
      complete={result => {setPending(undefined);if (result === 'manual') onManual()}}/>}
  </section>
}

function PopupSession({ opening, settings }: { opening:Opening; settings:Preferences }) {
  const t = useText()
  const [source,setSource] = useState<Source>(opening.category ? 'library' : 'history')
  const [manual,setManual] = useState(false)
  const onManual = () => setManual(true)
  const recording = opening.listening && settings.onboarded && !settings.paused
  return <div className="popup-session">
    <nav className="popup-sources" aria-label={t('quickPaste')} onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const buttons = [...event.currentTarget.querySelectorAll('button')]
      const index = buttons.indexOf(event.target as HTMLButtonElement)
      if (index < 0) return
      event.preventDefault()
      const rtl = document.documentElement.dir === 'rtl'
      const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1
      buttons[(index+step+buttons.length)%buttons.length]?.focus()
    }}>
      {sources.map(({key,icon}) => <Button key={key} icon={icon} aria-pressed={key===source} onClick={() => setSource(key)}>{t(key)}</Button>)}
    </nav>
    {source === 'protectedItems' ? <ProtectedRecords generation={opening.generation} onManual={onManual}/>
      : <RecordList key={source} scope={source === 'history' ? 'history' : 'library'}
        favorite={source === 'favorites'} pinned={source === 'pinnedItems'}
        defaultCategory={source === 'library' ? opening.category ?? '*' : '*'}
        popup={{generation:opening.generation,onManual}}/>}
    <footer className="popup-footer">
      {manual && <p className="popup-manual" role="status"><Copy size={16} aria-hidden="true"/>{t('manualPaste')}</p>}
      <div className="popup-footer-bar">
        <span className={'popup-monitor' + (recording ? ' recording' : '')}>
          {t(recording ? 'captureReady' : opening.listening ? 'capturePaused' : 'captureUnavailable')}
        </span>
        {source !== 'protectedItems' && <span><kbd dir="ltr">↑ ↓</kbd> {t('popupNavigate')} <kbd dir="ltr">Enter</kbd> {t('paste')}</span>}
      </div>
    </footer>
  </div>
}

export function Popup({ settings }: { settings:Preferences }) {
  const t = useText()
  const actions = useAction()
  const [opening,setOpening] = useState<Opening>()
  const [failure,setFailure] = useState(false)
  const [retry,setRetry] = useState(0)
  useEffect(() => {
    let ticket = 0
    let mounted = true
    const load = () => {
      const request = ++ticket
      void window.takwed.popupTarget().then(result => {
        if (mounted && request === ticket) {
          setOpening(result.ok ? result.data : undefined)
          setFailure(!result.ok)
        }
      }).catch(() => {if (mounted && request === ticket) setFailure(true)})
    }
    load()
    const off = window.takwed.onShown(load)
    const dismissed = window.takwed.onPopupDismissed(() => {ticket++;setOpening(undefined)})
    return () => {mounted=false;off();dismissed()}
  },[retry])
  useEffect(() => {
    const localKeys = new WeakSet<KeyboardEvent>()
    const captureLocalEscape = (event:KeyboardEvent) => {
      // A dialog can close and detach its focused element before the event bubbles to the popup.
      if (event.key === 'Escape' && document.querySelector('[role=dialog], :popover-open')) localKeys.add(event)
    }
    const escape = (event:KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || event.isComposing ||
        localKeys.has(event)) return
      event.preventDefault()
      void window.takwed.windowAction('close')
    }
    window.addEventListener('keydown',captureLocalEscape,true)
    window.addEventListener('keydown',escape)
    return () => {
      window.removeEventListener('keydown',captureLocalEscape,true)
      window.removeEventListener('keydown',escape)
    }
  },[])
  return <main className="popup-root">
    <Titlebar label="quickPaste" compact actions={<Button icon={AppWindow} aria-label={t('openApp')} title={t('openApp')}
      disabled={actions.busy} onClick={() => void actions.run(() => window.takwed.show('main'))}/>}/>
    {opening && <PopupGeneration.Provider value={opening.generation}>
      <PopupSession key={opening.generation} opening={opening} settings={settings}/>
    </PopupGeneration.Provider>}
    {!opening && <div className="list-state">
      {failure ? <><p role="alert">{t('startError')}</p><Button onClick={() => {setFailure(false);setRetry(value => value+1)}}>{t('retry')}</Button></>
        : <p role="status">{t('loading')}</p>}
    </div>}
  </main>
}
