import { Fragment, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Keyboard, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { AppErrorCode, Result } from '../../contracts/errors'
import { shortcutRecordingMs, type ShortcutTarget } from '../shared/api'
import type { Health, Preferences } from '../shared/model'
import { keyShortcut, parseShortcut } from '../shared/shortcut'
import { type Message, printScreenStatusLabels, useText, winVStatusLabels } from './i18n'
import { Button, Sheet, readResult } from './ui'
import { Field, ResetButton, SettingsCard, SettingsConfirm, SettingsFeedback, SettingsSelect, Switch, useSettingsAction } from './settings-controls'
import type { SaveSettings } from './settings-forms'

const functionTargets = ['openWindow','toggleCapture','lockVault'] as const
const builtinTargets = ['pasteShortcut','captureShortcut'] as const
type Target = (typeof builtinTargets)[number] | ShortcutTarget
function Chord({value}: {value:string}) {
  return <kbd dir="ltr" className="settings-chord">{value.split('+').map((key,index) => <Fragment key={key}>
    {index>0 && <span aria-hidden="true"> + </span>}
    <kbd>{key==='Control' ? 'Ctrl' : key}</kbd>
  </Fragment>)}</kbd>
}

function Recorder({current,title,occupied,close,save}: {
  current?:string;title:string;occupied:ReadonlySet<string>;close:()=>void;save:(value:string)=>Promise<Result<unknown>|undefined>
}) {
  const t = useText()
  const mutation = useSettingsAction()
  const [attempt,setAttempt] = useState(0)
  const [candidate,setCandidate] = useState<string>()
  const [captureError,setCaptureError] = useState<string>()
  const [ready,setReady] = useState(false)
  const armed = useRef(false)
  const active = useRef(false)
  const duplicate = candidate !== undefined && occupied.has(candidate)
  const confirm = useRef<HTMLButtonElement>(null)
  const accepted = !!candidate && !duplicate
  useEffect(() => {
    if (accepted) confirm.current?.focus()
  },[accepted])
  useEffect(() => {
    const id = crypto.randomUUID()
    let mounted = true
    armed.current = true
    active.current = false
    const end = () => void window.takwed.shortcutRecording({id,active:false})
    function capture(value:string) {
      if (!armed.current || !active.current) return
      armed.current = false
      setCaptureError(undefined)
      setCandidate(value)
    }
    const subscription = window.takwed.onShortcutChord(event => {
      if (event.id === id) capture(event.accelerator)
    })
    const keydown = (event:KeyboardEvent) => {
      if (!armed.current || !active.current || event.key === 'Escape' || event.key === 'Tab' || event.isComposing) return
      // Keep focused dialog buttons usable before any modifiers are held.
      if ((event.key === ' ' || event.key === 'Enter') && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) return
      const result = keyShortcut(event)
      if (!result) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.repeat) return
      if ('accelerator' in result) capture(result.accelerator)
      else setCaptureError('errors.' + result.error)
    }
    function stop(reason:string) {
      if (armed.current) {
        armed.current = false
        setCaptureError(reason)
        setReady(false)
      }
      active.current = false
      end()
    }
    const blur = () => stop('desktop.recorderLostFocus')
    document.addEventListener('keydown',keydown,true)
    window.addEventListener('blur',blur)
    void window.takwed.shortcutRecording({id,active:true}).then(result => {
      if (!mounted || !armed.current) {end();return}
      if (result.ok) {
        active.current = true
        setReady(true)
      } else stop(result.error.messageKey)
    }).catch(() => {if (mounted) stop('errors.INTERNAL_ERROR')})
    const timeout = window.setTimeout(() => stop('desktop.recorderTimeout'),shortcutRecordingMs)
    return () => {
      mounted = false
      window.clearTimeout(timeout)
      window.removeEventListener('blur',blur)
      document.removeEventListener('keydown',keydown,true)
      subscription()
      end()
    }
  },[attempt])

  function retry() {
    setCandidate(undefined)
    setCaptureError(undefined)
    setReady(false)
    mutation.clear()
    setAttempt(value => value + 1)
  }
  return <Sheet title="recordShortcut" description="recorderHelp" busy={mutation.busy} close={close}>
    <div className="settings-recorder">
      <p><strong><bdi>{title}</bdi></strong>{current && <Chord value={current}/>}</p>
      <div className="settings-recorder-stage" data-recording={ready && !candidate}>
        <Keyboard size={24} aria-hidden="true"/>
        <div role="status">{candidate ? <Chord value={candidate}/> : t(ready ? 'recordingPrompt' : captureError ? 'recordingStopped' : 'loading')}</div>
      </div>
      <SettingsFeedback feedback={captureError || duplicate ? {key:captureError ?? 'errors.HOTKEY_DUPLICATE',error:true} : mutation.feedback}/>
    </div>
    <div className="dialog-actions">
      <Button disabled={mutation.busy} onClick={close}>{t('cancel')}</Button>
      {(candidate || (captureError && !ready)) && <Button disabled={mutation.busy} onClick={retry}>{t('recordAgain')}</Button>}
      <Button ref={confirm} className="primary" disabled={!accepted || mutation.busy} onClick={() => {
        if (!candidate || duplicate) return
        void mutation.run(async () => {
          const result = await save(candidate)
          if (!result) throw new Error()
          return result
        }).then(result => {if (result?.ok) close()})
      }}>{t(mutation.busy ? 'working' : 'confirmShortcut')}</Button>
    </div>
  </Sheet>
}

export function ShortcutCenter({settings,defaults,health,busy,save}: {
  settings:Preferences;defaults?:Preferences;health?:Health;busy:boolean;save:SaveSettings
}) {
  const t = useText()
  const {t:translate} = useTranslation()
  const operation = useSettingsAction()
  const [editing,setEditing] = useState<{target:Target;title:string;current?:string;trigger:HTMLElement}>()
  const [removing,setRemoving] = useState<string>()
  const [category,setCategory] = useState<`category:${string}`>()
  const list = useQuery({queryKey:['shortcuts'],queryFn:async () => readResult(await window.takwed.shortcuts())})
  const categories = useQuery({queryKey:['categories'],queryFn:async () => readResult(await window.takwed.categories())})
  const assignments = list.data ?? []
  const assigned = new Map(assignments.map(row => [row.target,row]))
  const disabled = busy || operation.busy || health?.shortcutsSupported !== true || !list.isSuccess
  const options = categories.data?.map(row => ({value:`category:${row.id}` as const,label:row.name})) ?? []
  const currentCategory = options.find(row => row.value === category) ?? options[0]
  const occupied = new Set<string>()
  for (const [target,value] of [...builtinTargets.map(key => [key,settings[key]] as const),
    ...assignments.map(row => [row.target,row.accelerator] as const)]) {
    if (target === editing?.target) continue
    const parsed = parseShortcut(value)
    if ('accelerator' in parsed) occupied.add(parsed.accelerator)
  }
  function row({target,title,description,current,registered,issue,id}: {
    target:Target;title:string;description?:Message;current?:string;registered?:boolean;issue?:AppErrorCode;id?:string
  }) {
    const builtin = target === 'pasteShortcut' || target === 'captureShortcut' ? target : undefined
    const reset = builtin && defaults?.[builtin]
    const status = !current ? 'shortcutUnassigned' : registered ? 'registered' : 'shortcutInactive'
    const label = t(current ? 'editNamedShortcut' : 'recordNamedShortcut',{name:title})
    return <div className="settings-row settings-shortcut-row" key={target} id={'setting-' + target}>
      <div className="settings-copy"><strong><bdi>{title}</bdi></strong>{description && <p>{t(description)}</p>}
        {issue && issue !== 'HOTKEY_UNAVAILABLE' && <p className="settings-inline-error">{translate('errors.'+issue)}</p>}</div>
      <div className="settings-shortcut-controls">
        <div className="settings-shortcut-state">
          {current && <Chord value={current}/>}
          <span className={'settings-state ' + (registered ? 'is-active' : '')}>{t(status)}</span>
        </div>
        <div className="settings-action-group">
          <Button icon={current ? Pencil : Plus} aria-label={label} title={label} disabled={disabled}
            onClick={event => setEditing({target,title,current,trigger:event.currentTarget})}>
            {t(current ? 'edit' : 'recordShortcut')}
          </Button>
          {builtin && reset && reset !== current &&
            <ResetButton label={builtin} disabled={disabled} onClick={() => void save({[builtin]:reset})}/>}
          {id && <Button icon={Trash2} className="settings-icon-button subtle-danger" disabled={busy || operation.busy}
            aria-label={t('clearNamedShortcut',{name:title})} title={t('clearNamedShortcut',{name:title})}
            onClick={() => {operation.clear();setRemoving(id)}}/>}
        </div>
      </div>
    </div>
  }
  function closeRecorder() {
    const trigger = editing?.trigger
    setEditing(undefined)
    requestAnimationFrame(() => trigger?.focus())
  }
  const replacements = [
    {key:'replaceWinV',label:'winV',help:'winVSettingsHelp',chord:'Win+V',status:health?.winVStatus,labels:winVStatusLabels},
    {key:'replacePrintScreen',label:'printScreenReplacement',help:'printScreenSettingsHelp',chord:'Print Screen',
      status:health?.printScreenStatus,labels:printScreenStatusLabels},
  ] as const
  const repair = useSettingsAction()
  const repairable = replacements.some(({key,status}) => settings[key] && status && status !== 'paused')
  return <>
    <SettingsCard title="windowsShortcut">
      {replacements.map(({key,label,help,chord,status,labels}) => <div key={key}>
        <Switch label={label} description={help} checked={settings[key]}
          disabled={busy || !status || (status === 'unavailable' && !settings[key])}
          onChange={checked=>void save({[key]:checked})} />
        <div className="settings-card-actions">
          <Chord value={chord}/>
          <span role="status" className={'settings-state ' + (status === 'registered' ? 'is-active' : '')}>
            {t(status ? labels[status] : 'loading')}
          </span>
        </div>
      </div>)}
      {replacements.some(({key}) => settings[key]) && <div className="settings-card-actions" id="setting-repairShortcutReplacements">
        <Button icon={RotateCcw} disabled={busy || repair.busy || !repairable}
          onClick={() => void repair.run(window.takwed.repairShortcutReplacements,'shortcutReplacementsRepaired')}>
          {t('repairShortcutReplacements')}
        </Button>
        <SettingsFeedback feedback={repair.feedback}/>
      </div>}
    </SettingsCard>
    <SettingsCard title="functionShortcuts" description="shortcutRecordingRules">
      {health?.shortcutsSupported === false && <p className="settings-inline-error" role="status">{t('shortcutsUnavailableSettings')}</p>}
      {!health && <p className="settings-inline-error" role="status">{t('shortcutStatusUnavailable')}</p>}
      {list.isPending ? <p role="status">{t('loading')}</p> : list.isError ? <p role="alert">{t('unavailable')}</p> : null}
      {row({target:'pasteShortcut',title:t('pasteShortcut'),description:'pasteShortcutDescription',current:settings.pasteShortcut,
        registered:health?.pasteShortcutRegistered,issue:health?.pasteShortcutIssue})}
      {row({target:'captureShortcut',title:t('captureShortcut'),description:'captureShortcutDescription',current:settings.captureShortcut,
        registered:health?.captureShortcutRegistered,issue:health?.captureShortcutIssue})}
      {functionTargets.map(target => row({target,title:t(target),description:`${target}Help`,current:assigned.get(target)?.accelerator,
        registered:assigned.get(target)?.registered,issue:assigned.get(target)?.issue,id:assigned.get(target)?.id}))}
    </SettingsCard>
    <SettingsCard title="categoryShortcutsOnly" description="categoryShortcutsHelp">
      {list.isSuccess && assignments.filter(entry => entry.target.startsWith('category:')).map(entry => row({
        target:entry.target as ShortcutTarget,title:entry.category ?? t('category'),current:entry.accelerator,
        registered:entry.registered,issue:entry.issue,id:entry.id,
      }))}
      {categories.isPending ? <p role="status">{t('loading')}</p> : categories.isError ? <p role="alert">{t('unavailable')}</p>
        : currentCategory ? <Field label="bindingTarget" control={attrs => <>
          <SettingsSelect {...attrs} value={currentCategory.value} options={options} disabled={disabled}
            onChange={setCategory}/>
          <Button icon={Plus} disabled={disabled} onClick={event => setEditing({target:currentCategory.value,title:currentCategory.label,
            current:assigned.get(currentCategory.value)?.accelerator,trigger:event.currentTarget})}>{t(assigned.has(currentCategory.value) ? 'edit' : 'addShortcut')}</Button>
        </>}/> : <div className="settings-card-actions" id="setting-bindingTarget"><p className="muted">{t('categoryShortcutEmpty')}</p></div>}
      {!removing && <SettingsFeedback feedback={operation.feedback}/>}
    </SettingsCard>
    {editing && <Recorder title={editing.title} current={editing.current} occupied={occupied} close={closeRecorder} save={async accelerator => {
      const {target} = editing
      if (target === 'pasteShortcut' || target === 'captureShortcut') return save({[target]:accelerator})
      const result = await window.takwed.setShortcut({target,accelerator})
      if (result.ok) void operation.run(async () => result,'settingsSaved')
      return result
    }}/>}
    {removing && <SettingsConfirm title="clearShortcut" description="clearShortcutPrompt" danger busy={operation.busy}
      close={() => setRemoving(undefined)} confirm={() => void operation.run(() => window.takwed.removeShortcut({id:removing}),'settingsSaved')
        .then(result => {if (result?.ok) setRemoving(undefined)})}>
      <SettingsFeedback feedback={operation.feedback}/>
    </SettingsConfirm>}
  </>
}
