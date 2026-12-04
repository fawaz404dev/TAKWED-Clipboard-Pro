import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, ChevronRight, Clipboard, FolderOpen, History, Keyboard, Search } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import brand from '../../assets/brand/takwed-clipboard-pro-app-icon-original.png'
import type { Preferences } from '../shared/model'
import { Button, DateValue, Empty, Sheet, Titlebar, readResult, useAction } from './ui'
import { type Message, useText } from './i18n'
import { RecordList, defaultRecordFilters, type RecordFilters } from './records'
import { NativeSelect } from './toolbar'
import { BackupPage, DiagnosticsPage, HelpPage, NotificationsPage, RecyclePage, StoragePage, UploadsPage, useHealth } from './pages'
import { VaultPage } from './vault-page'
import CommandPalette from './command'
import { Sidebar, type WorkspacePage as Page } from './sidebar'

const SettingsPage = lazy(() => import('./settings').then(module => ({default:module.SettingsPage})))
const AboutPage = lazy(() => import('./about'))

export function StartupMessage({text}:{text:Message}) {
  const t = useText()
  return <div className="workspace"><Titlebar compact/><span className="startup" role="status">{t(text)}</span></div>
}

function CaptureStatus({ settings }: { settings: Preferences }) {
  const t = useText()
  const health = useHealth()
  const available = health.data?.listening ?? false
  const active = available && !settings.paused && settings.onboarded
  return <span className={'status-chip ' + (active ? 'online' : '')}>
    <span aria-hidden="true"/>{t(active ? 'captureReady' : available ? 'capturePaused' : 'captureUnavailable')}
  </span>
}

function Overview({ settings, go }: { settings: Preferences; go: (page: Page) => void }) {
  const t = useText()
  const action = useAction()
  const health = useHealth()
  const quickPasteChord = health.data?.winVStatus === 'registered' ? 'Win+V'
    : health.data?.pasteShortcutRegistered ? settings.pasteShortcut.replace('Control','Ctrl') : undefined
  const activity = useQuery({
    queryKey:['overview-activity'],
    queryFn:async () => readResult(await window.takwed.list({scope:'history',offset:0,search:''})),
  })
  const rows = activity.data?.items.slice(0,4) ?? []
  return <>
    <section className="hero">
      <div className="hero-content">
        <CaptureStatus settings={settings}/>
        <h1>{t('welcomeTitle')}</h1>
        <p>{t('welcomeBlurb')}</p>
        <div className="actions">
          <Button className="primary" icon={History} onClick={() => go('history')}>{t('history')}</Button>
          <Button className="hero-button" icon={Camera} disabled={action.busy}
            onClick={() => void action.run(window.takwed.startCapture)}>{t('capture')}</Button>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true"><img src={brand} alt="" /></div>
    </section>
    <div className="overview-actions">
      <button type="button" className="overview-card" aria-label={t('aboutOpenPaste')} disabled={action.busy}
        onClick={() => void action.run(() => window.takwed.show('popup'))}>
        <span className="record-icon"><Keyboard aria-hidden="true"/></span>
        <span><strong>{t('quickPaste')}</strong>{quickPasteChord && <kbd dir="ltr">{quickPasteChord}</kbd>}</span>
        <ChevronRight className="directional" size={18} aria-hidden="true"/>
      </button>
      <button type="button" className="overview-card" onClick={() => go('library')}>
        <span className="record-icon alt"><FolderOpen aria-hidden="true"/></span>
        <span><strong>{t('library')}</strong><small>{t('libraryIntro')}</small></span>
        <ChevronRight className="directional" size={18} aria-hidden="true"/>
      </button>
    </div>
    <section className="panel overview-activity">
      <header><h2>{t('recent')}</h2><Button icon={ChevronRight} className="directional" onClick={() => go('history')}>{t('history')}</Button></header>
      {activity.isPending ? <p className="list-state">{t('loading')}</p> : activity.isError
        ? <p className="list-state" role="alert">{t('unavailable')}</p> : !rows.length
          ? <Empty icon={Clipboard} title="emptyHistory" body="emptyHistoryBody"/>
          : rows.map(row => <article key={row.id} className="data-row">
            {row.image ? <img className="record-image" src={row.image} alt={t('image')}/>
              : <span className={'record-icon icon-' + row.type}><Clipboard size={18} aria-hidden="true"/></span>}
            <div className="data-copy"><strong dir="auto">{row.title || row.preview || t(row.type)}</strong>
              <DateValue value={row.timestamp}/></div>
            <Button disabled={action.busy}
              onClick={() => void action.run(() => window.takwed.useRecord({scope:'history',id:row.id,mode:'copy'}),'copied')}>{t('copy')}</Button>
          </article>)}
    </section>
  </>
}

function Onboarding({ settings }: { settings: Preferences }) {
  const t = useText()
  const {run,busy} = useAction()
  const [startup,setStartup] = useState(false)
  const health = useHealth()
  const startupAvailable = health.data?.startupSupported === true && health.data.startupStatus !== 'unavailable'
  function change(patch:Partial<Preferences>) {return run(() => window.takwed.updateSettings(patch))}
  return <Sheet title="onboardingTitle" description="onboardingInfo">
    <div className="form">
      <label>{t('language')}
        <NativeSelect value={settings.locale} onChange={event => void change({locale:event.target.value as Preferences['locale']})}>
          <option value="en-US">English</option><option value="ar-EG">العربية</option>
        </NativeSelect>
      </label>
      <label className="toggle-line"><span>{t('startupConsent')}</span>
        <input type="checkbox" checked={startup && startupAvailable} disabled={busy || !startupAvailable}
          aria-describedby={startupAvailable ? undefined : 'startup-onboarding-status'} onChange={event => setStartup(event.target.checked)} /></label>
      {!startupAvailable && <small id="startup-onboarding-status" className="muted">
        {t(health.isPending ? 'loading' : health.isError ? 'unavailable' : 'startupUnavailable')}
      </small>}
      <Button className="primary" disabled={busy}
        onClick={() => void change(startup && startupAvailable ? {onboarded:true,startup:true} : {onboarded:true})}>{t('startHere')}</Button>
    </div>
  </Sheet>
}

export function MainWorkspace({ settings }: { settings: Preferences }) {
  const [page,setPage] = useState<Page>('overview')
  const [settingsOpened,setSettingsOpened] = useState(false)
  const [filters,setFilters] = useState<Record<'history'|'library'|'favorites',RecordFilters>>({
    history:defaultRecordFilters,library:defaultRecordFilters,favorites:defaultRecordFilters,
  })
  const [libraryVisit,setLibraryVisit] = useState(0)
  const [search,setSearch] = useState(false)
  const [sidebarCompact,setSidebarCompact] = useState(false)
  const content=useRef<HTMLElement>(null)
  const t = useText()
  const action = useAction()
  const go = (next:Page) => {
    if (next === 'settings') setSettingsOpened(true)
    setPage(next)
  }
  const openQuickPaste = () => void action.run(() => window.takwed.show('popup'))
  const filterState = (page:keyof typeof filters) => ({
    value:filters[page],onChange:(next:RecordFilters) => setFilters(current => ({...current,[page]:next})),
  })
  useEffect(() => {
    const open = (event:KeyboardEvent) => {
      if (settings.onboarded && event.ctrlKey && !event.altKey && !event.shiftKey && !event.isComposing &&
        (event.key.toLowerCase() === 'k' || event.code === 'KeyK') && !document.querySelector('[role=dialog], :popover-open')) {
        event.preventDefault()
        setSearch(true)
      }
    }
    window.addEventListener('keydown',open)
    return () => window.removeEventListener('keydown',open)
  },[settings.onboarded])
  useEffect(() => {
    const take = () => void window.takwed.takeSettingsRequest().then(result => {
      if (result.ok && result.data) {
        setSettingsOpened(true)
        setPage('settings')
      }
    }).catch(() => undefined)
    const unsubscribe = window.takwed.onShown(take)
    take()
    return unsubscribe
  },[])
  const pages:Record<Exclude<Page,'settings'>,ReactNode> = {
    overview:<Overview settings={settings} go={go}/>,
    history:<RecordList key="history" scope="history" sharedFilters={filterState('history')}/>,
    library:<RecordList key={'library-'+libraryVisit} scope="library" sharedFilters={filterState('library')}/>,
    favorites:<RecordList key="favorites" scope="library" favorite sharedFilters={filterState('favorites')}/>,
    vault:<VaultPage/>,recycle:<RecyclePage/>,backups:<BackupPage/>,uploads:<UploadsPage/>,
    diagnostics:<DiagnosticsPage/>,notifications:<NotificationsPage/>,
    help:<HelpPage/>,about:<Suspense fallback={<p role="status">{t('loading')}</p>}>
      <AboutPage settings={settings} go={go}/>
    </Suspense>,storage:<StoragePage/>,
  }
  return <div className="workspace">
    <Titlebar label={page}/>
    <a className="skip-link" href="#workspace-content" onClick={event => {event.preventDefault();content.current?.focus()}}>{t('skipToContent')}</a>
    <div className="main-grid" data-sidebar={sidebarCompact ? 'compact' : 'expanded'}>
      <Sidebar page={page} settings={settings} compact={sidebarCompact} toggle={() => setSidebarCompact(value => !value)}
        go={go} openQuickPaste={openQuickPaste} quickPasteBusy={action.busy}/>
      <main className="workspace-main" id="workspace-content" ref={content} tabIndex={-1}>
        <div className="topbar">
          <div className="actions toolbar-actions">
            <Button icon={Search} title={t('globalSearch')} onClick={() => setSearch(true)}>{t('globalSearch')}<kbd dir="ltr">Ctrl+K</kbd></Button>
            <Button icon={Keyboard} aria-label={t('quickPaste')} title={t('quickPaste')} disabled={action.busy}
              onClick={openQuickPaste}/>
          </div>
          <div className="actions toolbar-actions">
            <Button aria-pressed={settings.paused} disabled={action.busy}
              onClick={() => void action.run(() => window.takwed.updateSettings({paused:!settings.paused}))}>{t(settings.paused ? 'resume' : 'pause')}</Button>
            <Button icon={Camera} className="primary" disabled={action.busy}
              onClick={() => void action.run(window.takwed.startCapture)}>{t('capture')}</Button>
          </div>
        </div>
        {page !== 'settings' && <div className="page" key={page}>{pages[page]}</div>}
        {settingsOpened && <div className={page === 'settings' ? 'page' : undefined} hidden={page !== 'settings'}>
          <Suspense fallback={<p role="status">{t('loading')}</p>}>
            <SettingsPage settings={settings} go={go}/>
          </Suspense>
        </div>}
      </main>
    </div>
    {!settings.onboarded && <Onboarding settings={settings}/>}
    {search && <CommandPalette close={() => setSearch(false)} openCategory={id => {
      setFilters(current => ({...current,library:{...current.library,category:id}}))
      setLibraryVisit(visit => visit+1)
      setPage('library')
    }}/>}
  </div>
}

