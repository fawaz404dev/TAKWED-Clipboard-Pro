import { Fragment, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArrowUpRight, Bell, Camera, ChevronRight, Clipboard, CloudUpload, Database,
  HeartPulse, Info, Keyboard, Monitor, RotateCcw, Search, Shield, SlidersHorizontal } from 'lucide-react'
import type { Preferences } from '../shared/model'
import { type Message, useText } from './i18n'
import { Button, readResult } from './ui'
import { SearchField } from './toolbar'
import { useHealth } from './pages'
import { Field, ResetButton, SettingsCard, SettingsConfirm, SettingsFeedback, SettingsSelect, Switch, useSettingsAction } from './settings-controls'
import { CaptureForm, EditorDefaultsForm, ExclusionsForm, ExportFolder, ExportForm, RetentionForm, RetentionImpact,
  settingsEditorTools, type SettingsEditorTool } from './settings-forms'
import { ShortcutCenter } from './settings-shortcuts'
import './settings.css'

const sections = {
  appearance: {name:'appearance',description:'appearanceSettingsHelp',icon:Monitor,keys:['theme','locale','compact','reducedMotion'],
    search:['theme','language','compact','reduceMotion']},
  windows: {name:'behavior',description:'windowsSettingsHelp',icon:SlidersHorizontal,keys:['startup'],
    search:['startupConsent','closeBehavior']},
  clipboard: {name:'clipboardPreferences',description:'clipboardSettingsHelp',icon:Clipboard,keys:['paused','maskPreviews','excludedApps'],
    search:['pause','maskPreviews','excludedExecutables']},
  retention: {name:'retention',description:'retentionSettingsHelp',icon:Archive,keys:['historyDays','recycleDays'],
    search:['historyDays','recycleDays','cleanExpired']},
  shortcuts: {name:'shortcuts',description:'shortcutsSettingsHelp',icon:Keyboard,keys:['pasteShortcut','captureShortcut','replaceWinV','replacePrintScreen'],
    search:['winV','printScreenReplacement','pasteShortcut','captureShortcut','openWindow','toggleCapture','lockVault','bindingTarget']},
  capture: {name:'settingsCapture',description:'screenshotSettingsHelp',icon:Camera,keys:['captureDefaults','editorDefaults'],
    search:['overlayDim','selectionBorder','dragThreshold','editorTool']},
  export: {name:'exportSettings',description:'exportSectionHelp',icon:Database,keys:['quickSave','exportFormat','exportQuality','exportPrefix'],
    search:['format','imageQuality','filenamePrefix','quickSave','chooseFolder']},
  sharing: {name:'sharingSettings',description:'sharingSettingsHelp',icon:Bell,keys:['uploadEnabled','systemNotifications','toastDuration'],
    search:['upload','providerConnectivity','systemNotices','toastDuration']},
  system: {name:'systemSettings',description:'systemSettingsHelp',icon:Shield,keys:[],
    search:['vault','backups','storage','diagnostics','about']},
} as const satisfies Record<string,{name:Message;description:Message;icon:typeof Monitor;keys:readonly (keyof Preferences)[];search:readonly Message[]}>
type Section = keyof typeof sections
type Destination = {section:Section;control?:Message;tool?:{value:SettingsEditorTool};focusHeading?:boolean}
type SearchResult = {title:Message;target:Destination}
const sectionIds = Object.keys(sections) as Section[]
const consentKeys = new Set<keyof Preferences>(['startup','uploadEnabled'])
const related = [{page:'vault',icon:Shield},{page:'backups',icon:Archive},{page:'storage',icon:Database},
  {page:'diagnostics',icon:HeartPulse},{page:'about',icon:Info}] as const
type RelatedPage = (typeof related)[number]['page']

const compare = (value:unknown) => JSON.stringify(value)
const searchable = (value:string) => value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/ـ/g,'')
const searchTerms:Partial<Record<Message,readonly Message[]>> = {
  theme:['system','light','dark','themeHelp'],language:['languageRegion','localeHelp'],
  startupConsent:['startupTray','startupSettingsHelp'],pause:['clipboardMonitoring','pauseSettingsHelp'],
  excludedExecutables:['excludedApps','excludedHelp'],historyDays:['historyPresets'],
  winV:['windowsClipboardHistory','windowsShortcut'],printScreenReplacement:['windowsPrintScreen','windowsShortcut','printScreenShortName'],
  pasteShortcut:['quickPaste'],
  bindingTarget:['categoryShortcutsOnly'],editorTool:['editorDefaults'],
  format:['saveAs'],chooseFolder:['quickSaveLocation','defaultFolder'],
  systemNotices:['notifications'],providerConnectivity:['uploads'],
}

export function SettingsPage({settings,go}: {settings:Preferences;go:(page:RelatedPage)=>void}) {
  const t = useText()
  const client = useQueryClient()
  const defaults = useQuery({queryKey:['settings-defaults'],queryFn:async () => readResult(await window.takwed.defaultSettings())})
  const health = useHealth(true)
  const action = useSettingsAction()
  const startupStatus = health.data?.startupStatus
  const provider = useSettingsAction()
  const [location,setLocation] = useState<Destination>({section:'appearance'})
  const [query,setQuery] = useState('')
  const [visited,setVisited] = useState<Section[]>(['appearance'])
  const [reset,setReset] = useState<Section|'all'>()
  const [revision,setRevision] = useState<Partial<Record<Section,number>>>({})
  const root = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const resetAction = useSettingsAction()
  const term = searchable(query.trim())
  const input = useRef(false)
  const filtered = sectionIds.flatMap<SearchResult>(section => {
    if (!term) return []
    const info = sections[section]
    const matches = (title:Message) => searchable(t(title)).includes(term)
    const items:SearchResult[] = info.search.filter(control => matches(control) || searchTerms[control]?.some(matches))
      .map(control => ({title:control,target:{section,control}}))
    if (section === 'capture') {
      for (const tool of settingsEditorTools.filter(matches)) items.push({
        title:tool,target:{section,control:'editorTool',tool:{value:tool}},
      })
    }
    return [...(matches(info.name) || (!items.length && matches(info.description)) ? [{title:info.name,target:{section}}] : []),...items]
  })
  useLayoutEffect(() => {
    if (!input.current) return
    if (!location.control) {
      root.current?.closest('.page')?.scrollTo({top:0})
      if (location.focusHeading) document.getElementById('settings-heading-' + location.section)?.focus({preventScroll:true})
      return
    }
    const row = document.getElementById('setting-' + location.control)
    row?.scrollIntoView({block:'nearest'})
    const control = row?.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)')
    const heading = document.getElementById('settings-heading-' + location.section)
    const focusTarget = control ?? heading
    focusTarget?.focus({preventScroll:true})
  },[location])
  function visit(target:Destination) {
    input.current = true
    if (target.section === 'windows' || target.section === 'shortcuts') void health.refetch()
    setVisited(current => current.includes(target.section) ? current : [...current,target.section])
    setQuery('')
    action.clear()
    setLocation({...target,focusHeading:!!term})
  }
  function moveSearchFocus(event:KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && query) {
      event.preventDefault()
      setQuery('')
      search.current?.focus()
      return
    }
    if (event.key === 'Enter' && event.currentTarget === search.current && filtered.length === 1) {
      event.preventDefault()
      visit(filtered[0]!.target)
      return
    }
    if (!results.current || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' &&
      !(event.key === 'Enter' && event.currentTarget === search.current))) return
    const buttons = [...results.current.querySelectorAll('button')]
    if (!buttons.length) return
    const index = buttons.findIndex(button => button === document.activeElement)
    const next = event.key === 'ArrowUp' ? (index < 0 ? buttons.length - 1 : index - 1) : index + 1
    event.preventDefault()
    buttons[(next + buttons.length) % buttons.length]?.focus()
  }
  async function save(patch:Partial<Preferences>) {
    return action.run(async () => {
      const result = await window.takwed.updateSettings(patch)
      if (result.ok) {
        await client.cancelQueries({queryKey:['settings'],exact:true})
        client.setQueryData(['settings'],result.data)
        void client.invalidateQueries({queryKey:['settings'],exact:true})
      }
      if (patch.startup !== undefined) await client.invalidateQueries({queryKey:['health'],exact:true})
      return result
    },'settingsSaved')
  }
  const affected = reset === 'all' ? sectionIds.filter(id => id !== 'clipboard' && id !== 'shortcuts' && id !== 'system') : reset ? [reset] : []
  const resetKeys = affected.flatMap(id => [...sections[id].keys]).filter(key => reset !== 'all' || !consentKeys.has(key))
  const resetPatch = defaults.data ? Object.fromEntries(resetKeys
    .filter(key => compare(settings[key]) !== compare(defaults.data[key]))
    .map(key => [key,defaults.data[key]])) as Partial<Preferences> : {}
  const resetRetention = resetPatch.historyDays !== undefined || resetPatch.recycleDays !== undefined
  const confirmReset = () => {
    if (!defaults.data) return
    void resetAction.run(async () => {
      if (!Object.keys(resetPatch).length) {
        return {ok:true,data:settings} as const
      }
      const result = await save(resetPatch)
      if (!result) throw new Error()
      return result
    },'settingsResetDone').then(result => {
      if (!result?.ok) return
      setRevision(current => {
        const next = {...current}
        for (const id of affected) next[id] = (next[id] ?? 0) + 1
        return next
      })
      setReset(undefined)
    })
  }
  const available = !action.busy && !resetAction.busy
  const formProps = {settings,defaults:defaults.data,busy:!available,save}
  type Flag = 'compact'|'reducedMotion'|'paused'|'maskPreviews'|'quickSave'|'uploadEnabled'|'systemNotifications'
  function flag(key:Flag,label:Message,description?:Message,disabled=false) {
    const base = defaults.data?.[key]
    return <Switch label={label} description={description} checked={settings[key]} disabled={!available || disabled}
      onChange={value => void save({[key]:value})} reset={base !== undefined && base !== settings[key] &&
        <ResetButton label={label} disabled={!available || disabled} onClick={() => void save({[key]:base})}/>}/>
  }
  function choice<K extends 'theme'|'locale'|'toastDuration'>(key:K,label:Message,description:Message,
    options:ReadonlyArray<{value:string;label:string}>) {
    const base = defaults.data?.[key]
    return <Field label={label} description={description} reset={base !== undefined && base !== settings[key] &&
      <ResetButton label={label} disabled={!available} onClick={() => void save({[key]:base})}/>}
      control={attrs => <SettingsSelect {...attrs} options={options} disabled={!available} value={String(settings[key])}
        onChange={value => void save({[key]:key === 'toastDuration' ? Number(value) : value})}/>}/>
  }
  const views:Record<Section,ReactNode> = {
    appearance:<>
      <SettingsCard title="displaySettings" description="appearanceDisplayHelp">
        {choice('theme','theme','themeHelp',(['system','light','dark'] as const).map(value => ({value,label:t(value)})))}
        {flag('compact','compact','densityHelp')}
        {flag('reducedMotion','reduceMotion','settingsMotionHelp')}
      </SettingsCard>
      <SettingsCard title="languageRegion" description="languageSettingsHelp">
        {choice('locale','language','localeHelp',[{value:'en-US',label:t('localeEnglish')},{value:'ar-EG',label:t('localeArabic')}])}
      </SettingsCard>
    </>,
    windows:<SettingsCard title="startupTray" description="startupTrayHelp">
      <Switch label="startupConsent" description={health.data?.startupSupported ?
        startupStatus === 'unavailable' ? 'startupReadFailed' : 'startupSettingsHelp' : 'startupUnavailable'}
        checked={startupStatus === 'enabled'} disabled={!available || !startupStatus || startupStatus === 'unavailable'}
        onChange={startup=>void save({startup})}/>
      {startupStatus === 'blocked' && <p className="settings-inline-error" role="status">{t('startupBlocked')}</p>}
      {startupStatus === 'misconfigured' && <p className="settings-inline-error" role="status">{t('startupMisconfigured')}</p>}
      {startupStatus === 'disabled' && settings.startup && <p className="settings-inline-error" role="status">{t('startupMismatch')}</p>}
      {(startupStatus === 'blocked' || startupStatus === 'misconfigured') && <div className="settings-card-actions">
        <Button disabled={!available} onClick={()=>void save({startup:false})}>{t('startupRemoveEntry')}</Button>
      </div>}
      <div className="settings-row" id="setting-closeBehavior">
        <div className="settings-copy"><strong>{t('closeBehavior')}</strong><p>{t('closeBehaviorHelp')}</p></div>
      </div>
    </SettingsCard>,
    clipboard:<>
      <SettingsCard title="clipboardMonitoring" description="workspacePrivacy">
        <div className="settings-row">
          <div className="settings-copy"><strong>{t('listenerStatus')}</strong></div>
          <span className={'settings-state ' + (health.data?.listening && !settings.paused ? 'is-active' : '')}>
            {t(health.data?.listening ? settings.paused ? 'capturePaused' : 'captureReady' : 'captureUnavailable')}
          </span>
        </div>
        {flag('paused','pause','pauseSettingsHelp')}
        {flag('maskPreviews','maskPreviews','maskHelp')}
      </SettingsCard>
      <ExclusionsForm {...formProps}/>
    </>,
    retention:<RetentionForm {...formProps}/>,
    shortcuts:<ShortcutCenter {...formProps} health={health.data}/>,
    capture:<><CaptureForm {...formProps}/><EditorDefaultsForm {...formProps} requestedTool={location.section === 'capture' ? location.tool : undefined}/></>,
    export:<>
      <ExportForm {...formProps}/>
      <ExportFolder enabled={settings.quickSave}>{flag('quickSave','quickSave','quickSaveOptionHelp')}</ExportFolder>
    </>,
    sharing:<>
      <SettingsCard title="uploads" description="basePicSettingsHelp">
        {flag('uploadEnabled','upload','uploadSettingsHelp')}
        <div className="settings-row" id="setting-providerConnectivity">
          <div className="settings-copy"><strong>{t('providerConnectivity')}</strong><p>{t('providerTestHelp')}</p></div>
          <Button icon={CloudUpload} disabled={provider.busy} onClick={() => void provider.run(window.takwed.uploadConnectivity,'providerOnline')}>
            {t(provider.busy ? 'working' : 'providerConnectivity')}
          </Button>
        </div>
        <div className="settings-card-actions">
          <Button icon={ArrowUpRight} onClick={() => void provider.run(() => window.takwed.openLink('providerTerms'))} disabled={provider.busy}>{t('providerTerms')}</Button>
          <Button icon={ArrowUpRight} onClick={() => void provider.run(() => window.takwed.openLink('providerPrivacy'))} disabled={provider.busy}>{t('providerPrivacy')}</Button>
        </div>
        <SettingsFeedback feedback={provider.feedback}/>
      </SettingsCard>
      <SettingsCard title="notifications" description="noticeSettingsHelp">
        {flag('systemNotifications','systemNotices','systemNoticesHelp')}
        {choice('toastDuration','toastDuration','toastDurationHelp',[...new Set([3,6,10,15,settings.toastDuration])].sort((a,b) => a-b)
          .map(value => ({value:String(value),label:t('secondsValue',{value:new Intl.NumberFormat(document.documentElement.lang).format(value)})})))}
      </SettingsCard>
    </>,
    system:<SettingsCard title="systemTools" description="systemToolsHelp">
      {related.map(({page,icon}) => <div className="settings-row" id={'setting-'+page} key={page}>
        <div className="settings-copy"><strong>{t(page)}</strong><p>{t(`${page}SettingsHelp`)}</p></div>
        <Button icon={icon} onClick={() => go(page)}>{t('openNamedSettings',{name:t(page)})}</Button>
      </div>)}
    </SettingsCard>,
  }
  function beginReset(scope:Section|'all') {
    resetAction.clear()
    setReset(scope)
  }
  return <div className="settings-shell" ref={root}>
    <header className="settings-header">
      <div className="settings-heading"><span className="settings-heading-icon"><SlidersHorizontal size={22} aria-hidden="true"/></span>
        <div><h1>{t('settings')}</h1><p>{t('settingsIntro')}</p></div>
      </div>
      <SearchField inputRef={search} className="settings-search" label={t('searchSettings')} clearLabel={t('clearSettingsSearch')}
        value={query} onChange={setQuery} onKeyDown={moveSearchFocus}/>
    </header>
    <div className="settings-layout">
      <nav className="settings-nav" aria-label={t('settingsCategories')}>
        {sectionIds.map(section => {
          const {name,icon:Icon} = sections[section]
          return <button type="button" key={section} className="settings-nav-item"
            aria-current={!term && location.section === section ? 'page' : undefined} onClick={() => visit({section})}>
            <Icon size={17} aria-hidden="true"/><span>{t(name)}</span><ChevronRight className="directional" size={15} aria-hidden="true"/>
          </button>
        })}
        <Button className="settings-reset-all" icon={RotateCcw} disabled={!available || !defaults.isSuccess} onClick={() => beginReset('all')}>
          {t('restoreDefaults')}
        </Button>
        {defaults.isError && <p role="alert" className="settings-inline-error">{t('defaultsUnavailable')}</p>}
      </nav>
      <div className="settings-content">
        <SettingsFeedback feedback={term || reset ? undefined : resetAction.feedback ?? action.feedback}/>
        {term && <section className="settings-section" aria-label={t('settingsSearchResults')}>
          <header><h2>{t('settingsSearchResults')}</h2></header>
          {filtered.length ? <ul className="settings-results" ref={results}>{filtered.map(({title,target}) =>
            <li key={target.section+'-'+title}><Button className="settings-result" onKeyDown={moveSearchFocus} onClick={() => visit(target)}>
              <span><strong>{t(title)}</strong><small>{t(sections[target.section].name)}</small></span>
              <ChevronRight className="directional" size={16} aria-hidden="true"/>
            </Button></li>)}</ul>
            : <div className="settings-card settings-no-results"><Search size={22} aria-hidden="true"/>
              <h3>{t('noSettingsResults')}</h3><p>{t('noSettingsResultsHelp')}</p></div>}
        </section>}
        {visited.map(section => {
          const info = sections[section]
          return <section className="settings-section" key={section}
            hidden={!!term || location.section !== section} aria-labelledby={'settings-heading-'+section}>
            <header><h2 tabIndex={-1} id={'settings-heading-'+section}>{t(info.name)}</h2><p>{t(info.description)}</p></header>
            <Fragment key={revision[section] ?? 0}>{views[section]}</Fragment>
            {!!info.keys.length && <div className="settings-section-footer">
              <Button icon={RotateCcw} disabled={!available || !defaults.isSuccess || (section === 'shortcuts' && !health.data?.shortcutsSupported)}
                onClick={() => beginReset(section)}>{t(section === 'shortcuts' ? 'resetBuiltins' : 'resetSection')}</Button>
            </div>}
          </section>
        })}
      </div>
    </div>
    {reset && <SettingsConfirm title={reset === 'all' ? 'restoreDefaults' : reset === 'shortcuts' ? 'resetBuiltins' : 'resetSection'}
      description={reset === 'all' ? 'restoreDefaultsPrompt' : reset === 'shortcuts' ? 'resetBuiltinsPrompt' :
        reset === 'clipboard' ? 'resetClipboardPrompt' : 'resetSectionPrompt'} danger={resetRetention || reset === 'clipboard'}
      busy={action.busy || resetAction.busy} close={() => setReset(undefined)} confirm={confirmReset}>
      {resetRetention && <RetentionImpact historyDays={resetPatch.historyDays ?? settings.historyDays} recycleDays={resetPatch.recycleDays ?? settings.recycleDays}/>}
      <SettingsFeedback feedback={resetAction.feedback}/>
    </SettingsConfirm>}
  </div>
}
