import { useEffect, useRef, type KeyboardEvent } from 'react'
import {
  Archive, ArrowUpRight, Bell, CircleHelp, CloudUpload, Database, FolderOpen, HeartPulse, History,
  Home, Info, KeyRound, PanelLeftClose, PanelLeftOpen, ShieldCheck, SlidersHorizontal, Star, Trash2, Zap,
} from 'lucide-react'
import brand from '../../assets/brand/app-icon-128.png'
import type { Preferences } from '../shared/model'
import { useText } from './i18n'
import { useHealth } from './pages'
import { Button } from './ui'
import './sidebar.css'

const groups = [
  {title:'workspace',items:[
    {key:'overview',icon:Home},{key:'history',icon:History},{key:'library',icon:FolderOpen},
    {key:'favorites',icon:Star},{key:'vault',icon:KeyRound},
  ]},
  {title:'sidebarData',items:[
    {key:'recycle',icon:Trash2},{key:'backups',icon:Archive},
    {key:'uploads',icon:CloudUpload},{key:'storage',icon:Database},
  ]},
  {title:'sidebarApp',items:[
    {key:'settings',icon:SlidersHorizontal},{key:'diagnostics',icon:HeartPulse},
    {key:'notifications',icon:Bell},{key:'help',icon:CircleHelp},{key:'about',icon:Info},
  ]},
] as const

export type WorkspacePage = (typeof groups)[number]['items'][number]['key']

function moveFocus(event:KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
  if (!(event.target instanceof HTMLButtonElement)) return
  const buttons = [...event.currentTarget.querySelectorAll('button')]
  const index = buttons.indexOf(event.target)
  if (index === -1) return
  event.preventDefault()
  const last = buttons.length - 1
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? last :
    event.key === 'ArrowDown' ? Math.min(last,index+1) : Math.max(0,index-1)
  buttons[next]?.focus()
  if (next === 0) event.currentTarget.scrollTop = 0
}

export function Sidebar({page,settings,compact,toggle,go,openQuickPaste,quickPasteBusy}: {
  page:WorkspacePage;settings:Preferences;compact:boolean;toggle:()=>void;go:(page:WorkspacePage)=>void
  openQuickPaste:()=>void;quickPasteBusy:boolean
}) {
  const t = useText()
  const health = useHealth()
  const quickPasteChord = health.data?.winVStatus === 'registered' ? 'Win+V'
    : health.data?.pasteShortcutRegistered ? settings.pasteShortcut.replace('Control','Ctrl') : undefined
  const navigation = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!navigation.current) return
    if (page === 'overview') navigation.current.scrollTop = 0
    else navigation.current.querySelector('[aria-current=page]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  },[page])
  const online = !!health.data?.listening && !settings.paused && settings.onboarded
  const status = t(health.isPending ? 'loading' : online ? 'captureReady' :
    health.data?.listening ? 'capturePaused' : 'captureUnavailable')
  const toggleLabel = t(compact ? 'sidebarExpand' : 'sidebarCollapse')
  return <aside className="sidebar">
    <div className="sidebar-header">
      <div className="sidebar-brand" aria-hidden="true">
        <img src={brand} alt="" width={40} height={40}/>
        <div className="sidebar-brand-copy"><strong>TAKWED</strong><span>Clipboard Pro</span></div>
      </div>
      <Button className="sidebar-toggle directional" icon={compact ? PanelLeftOpen : PanelLeftClose}
        aria-controls="workspace-navigation" aria-expanded={!compact} aria-label={toggleLabel} title={toggleLabel} onClick={toggle}/>
    </div>

    <button type="button" className="sidebar-launch" aria-label={t('sidebarQuickPaste')}
      title={t('sidebarQuickPaste')} disabled={quickPasteBusy} onClick={openQuickPaste}>
      <span className="sidebar-launch-icon"><Zap size={19} aria-hidden="true"/></span>
      <span className="sidebar-launch-copy">
        <strong>{t('quickPaste')}</strong>
        {quickPasteChord && <kbd dir="ltr">{quickPasteChord}</kbd>}
      </span>
      <ArrowUpRight className="sidebar-launch-arrow directional" size={16} aria-hidden="true"/>
    </button>

    <nav className="sidebar-nav" id="workspace-navigation" ref={navigation} aria-label={t('navigation')} onKeyDown={moveFocus}>
      {groups.map(({title,items}) => <div className="sidebar-group" role="group" aria-label={t(title)} key={title}>
        <div className="sidebar-group-title" aria-hidden="true"><span>{t(title)}</span></div>
        <ul>
          {items.map(({key,icon:Icon}) => <li key={key}>
            <button type="button" className="nav-button" title={t(key)} aria-label={t(key)}
              aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
              <span className="sidebar-nav-icon"><Icon size={18} strokeWidth={1.8} aria-hidden="true"/></span>
              <span className="sidebar-nav-label">{t(key)}</span>
            </button>
          </li>)}
        </ul>
      </div>)}
    </nav>

    <div className="sidebar-status" data-online={online} title={status}>
      <span className="sidebar-status-icon"><ShieldCheck size={19} aria-hidden="true"/></span>
      <div className="sidebar-status-copy" role="status"><strong>{t('localOnly')}</strong><span>{status}</span></div>
    </div>
  </aside>
}
