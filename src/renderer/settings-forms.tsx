import { useState, type CSSProperties, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FolderOpen } from 'lucide-react'
import type { Result } from '../../contracts/errors'
import { preferences, type EditorDefaults, type Preferences } from '../shared/model'
import { type Message, useText } from './i18n'
import { Button, readResult } from './ui'
import { DraftActions, Field, ResetButton, SettingsCard, SettingsConfirm, SettingsFeedback, SettingsSelect, useSettingsAction } from './settings-controls'

export type SaveSettings = (patch:Partial<Preferences>) => Promise<Result<Preferences> | undefined>
interface FormProps {
  settings:Preferences
  defaults?:Preferences
  busy:boolean
  save:SaveSettings
}

function useDraft<T>(saved:T) {
  const [draft,setDraft] = useState<T>()
  const value = draft ?? saved
  return {value,setDraft,discard:() => setDraft(undefined),dirty:JSON.stringify(value) !== JSON.stringify(saved)}
}

export function ExclusionsForm({settings,defaults,busy,save}:FormProps) {
  const t = useText()
  const draft = useDraft(settings.excludedApps.join('\n'))
  const names = [...new Set(draft.value.split('\n').map(value => value.trim().toLowerCase()).filter(Boolean))]
  const valid = preferences.shape.excludedApps.safeParse(names).success
  const dirty = JSON.stringify(names) !== JSON.stringify(settings.excludedApps)
  return <SettingsCard title="excludedApps" description="excludedHelp">
    <form noValidate onSubmit={event => {
      event.preventDefault()
      if (dirty && valid && !busy) void save({excludedApps:names}).then(result => {if (result?.ok) draft.discard()})
    }}>
      <Field label="excludedExecutables" error={valid ? undefined : 'invalidExclusions'}
        reset={defaults && draft.value !== defaults.excludedApps.join('\n') &&
          <ResetButton label="excludedExecutables" disabled={busy} onClick={() => draft.setDraft(defaults.excludedApps.join('\n'))}/>}
        control={attrs => <textarea {...attrs} dir="ltr" rows={4} maxLength={6000} disabled={busy} placeholder={t('excludedExample')}
          value={draft.value} onChange={event => draft.setDraft(event.target.value)}/>}/>
      <DraftActions dirty={dirty} busy={busy} valid={valid} cancel={draft.discard}/>
    </form>
  </SettingsCard>
}

export function RetentionImpact({historyDays,recycleDays}:Pick<Preferences,'historyDays'|'recycleDays'>) {
  const t = useText()
  const {i18n} = useTranslation()
  const impact = useQuery({queryKey:['retention-impact',historyDays,recycleDays],staleTime:0,
    queryFn:async () => readResult(await window.takwed.retentionImpact({historyDays,recycleDays}))})
  const format = new Intl.NumberFormat(i18n.language)
  if (impact.isPending) return <p role="status">{t('loading')}</p>
  if (impact.isError) return <p role="alert">{t('retentionEstimateUnavailable')}</p>
  return <p className="settings-impact">{t('retentionEstimate',{history:format.format(impact.data.history),recycle:format.format(impact.data.recycle)})}</p>
}

export function RetentionForm({settings,defaults,busy,save}:FormProps) {
  const t = useText()
  const {i18n} = useTranslation()
  const history = useDraft(String(settings.historyDays))
  const recycle = useDraft(String(settings.recycleDays))
  const [confirm,setConfirm] = useState<'save'|'clean'>()
  const mutation = useSettingsAction()
  const historyValid = preferences.shape.historyDays.safeParse(Number(history.value)).success
  const recycleValid = preferences.shape.recycleDays.safeParse(Number(recycle.value)).success
  const valid = historyValid && recycleValid
  const dirty = history.dirty || recycle.dirty
  const days = confirm === 'save' ? {historyDays:Number(history.value),recycleDays:Number(recycle.value)} : settings
  const format = new Intl.NumberFormat(i18n.language)
  const discard = () => {history.discard();recycle.discard()}
  function apply() {
    if (confirm === 'clean') {
      void mutation.run(() => window.takwed.cleanExpired(true),'settingsSaved').then(result => {if (result?.ok) setConfirm(undefined)})
    } else if (valid) {
      void mutation.run(async () => {
        const result = await save(days)
        if (!result) throw new Error()
        return result
      }).then(result => {if (result?.ok) {discard();setConfirm(undefined)}})
    }
  }
  return <>
    <SettingsCard title="retention" description="retentionHelp">
      <form noValidate onSubmit={event => {
        event.preventDefault()
        if (dirty && valid && !busy) {mutation.clear();setConfirm('save')}
      }}>
        <Field label="historyDays" error={historyValid ? undefined : 'invalidRetention'}
          reset={defaults && history.value !== String(defaults.historyDays) &&
            <ResetButton label="historyDays" disabled={busy} onClick={() => history.setDraft(String(defaults.historyDays))}/>}
          control={attrs => <input {...attrs} dir="ltr" type="number" min={1} max={3650} step={1} disabled={busy}
            value={history.value} onChange={event => history.setDraft(event.target.value)}/>}/>
        <div className="settings-presets" role="group" aria-label={t('historyPresets')}>
          {[3,10,15,30,100].map(day => <Button key={day} className="settings-compact-button" disabled={busy}
            aria-pressed={Number(history.value) === day} onClick={() => history.setDraft(String(day))}>
            {t('daysValue',{value:format.format(day)})}
          </Button>)}
        </div>
        <Field label="recycleDays" error={recycleValid ? undefined : 'invalidRetention'}
          reset={defaults && recycle.value !== String(defaults.recycleDays) &&
            <ResetButton label="recycleDays" disabled={busy} onClick={() => recycle.setDraft(String(defaults.recycleDays))}/>}
          control={attrs => <input {...attrs} dir="ltr" type="number" min={1} max={3650} step={1} disabled={busy}
            value={recycle.value} onChange={event => recycle.setDraft(event.target.value)}/>}/>
        <DraftActions dirty={dirty} busy={busy} valid={valid} cancel={discard}/>
      </form>
    </SettingsCard>
    <SettingsCard title="cleanExpired" description="cleanExpiredHelp">
      <div className="settings-card-actions" id="setting-cleanExpired">
        <Button className="subtle-danger" disabled={busy} onClick={() => {mutation.clear();setConfirm('clean')}}>{t('cleanExpired')}</Button>
      </div>
      {!confirm && <SettingsFeedback feedback={mutation.feedback}/>}
    </SettingsCard>
    {confirm && <SettingsConfirm title={confirm === 'clean' ? 'cleanExpired' : 'retention'} description="retentionPrompt" danger
      busy={busy || mutation.busy} close={() => setConfirm(undefined)} confirm={apply}>
      <RetentionImpact historyDays={days.historyDays} recycleDays={days.recycleDays}/>
      <SettingsFeedback feedback={mutation.feedback}/>
    </SettingsConfirm>}
  </>
}

export function ExportForm({settings,defaults,busy,save}:FormProps) {
  const draft = useDraft({exportFormat:settings.exportFormat,exportQuality:String(settings.exportQuality),exportPrefix:settings.exportPrefix})
  const {value} = draft
  const quality = Number(value.exportQuality)
  const lossy = value.exportFormat !== 'png'
  const qualityValid = !lossy || preferences.shape.exportQuality.safeParse(quality).success
  const prefixValid = preferences.shape.exportPrefix.safeParse(value.exportPrefix).success
  const valid = qualityValid && prefixValid
  const dirty = value.exportFormat !== settings.exportFormat || value.exportPrefix !== settings.exportPrefix ||
    (lossy && value.exportQuality !== String(settings.exportQuality))
  return <SettingsCard title="exportSettings" description="exportSettingsHelp">
    <form noValidate onSubmit={event => {
      event.preventDefault()
      if (dirty && valid && !busy) void save({
        ...value,exportQuality:lossy ? quality : settings.exportQuality,
      }).then(result => {if (result?.ok) draft.discard()})
    }}>
      <Field label="format" reset={defaults && value.exportFormat !== defaults.exportFormat &&
        <ResetButton label="format" disabled={busy} onClick={() => draft.setDraft({...value,exportFormat:defaults.exportFormat})}/>}
        control={attrs => <SettingsSelect {...attrs} value={value.exportFormat} disabled={busy}
          options={[{value:'png',label:'PNG'},{value:'jpeg',label:'JPEG'},{value:'webp',label:'WebP'}]}
          onChange={exportFormat => draft.setDraft({...value,exportFormat})}/>}/>
      <Field label="imageQuality" description={lossy ? 'qualityHelp' : 'qualityUnavailable'} error={qualityValid ? undefined : 'invalidQuality'}
        reset={defaults && lossy && value.exportQuality !== String(defaults.exportQuality) &&
          <ResetButton label="imageQuality" disabled={busy} onClick={() => draft.setDraft({...value,exportQuality:String(defaults.exportQuality)})}/>}
        control={attrs => <input {...attrs} dir="ltr" type="number" min={10} max={100} step={1} disabled={busy || !lossy}
          value={lossy ? value.exportQuality : settings.exportQuality}
          onChange={event => draft.setDraft({...value,exportQuality:event.target.value})}/>}/>
      <Field label="filenamePrefix" description="prefixHelp" error={prefixValid ? undefined : 'invalidPrefix'}
        reset={defaults && value.exportPrefix !== defaults.exportPrefix &&
          <ResetButton label="filenamePrefix" disabled={busy} onClick={() => draft.setDraft({...value,exportPrefix:defaults.exportPrefix})}/>}
        control={attrs => <input {...attrs} dir="auto" maxLength={35} disabled={busy} value={value.exportPrefix}
          onChange={event => draft.setDraft({...value,exportPrefix:event.target.value})}/>}/>
      <DraftActions dirty={dirty} busy={busy} valid={valid} cancel={draft.discard}/>
    </form>
  </SettingsCard>
}

export function ExportFolder({enabled,children}: {enabled:boolean;children:ReactNode}) {
  const t = useText()
  const action = useSettingsAction()
  const folder = useQuery({queryKey:['export-folder'],queryFn:async () => readResult(await window.takwed.exportFolder())})
  return <SettingsCard title="quickSave" description="quickSaveHelp">
    {children}
    <div className="settings-row" id="setting-chooseFolder">
      <div className="settings-copy">
        <strong>{t('quickSaveLocation')}</strong>
        <p>{folder.isPending ? t('loading') : folder.isError ? t('unavailable') : folder.data ? <bdi dir="ltr">{folder.data}</bdi> : t('defaultFolder')}</p>
        {!enabled && <small>{t('quickSaveOff')}</small>}
      </div>
      <div className="settings-value settings-action-group">
        <Button icon={FolderOpen} disabled={action.busy || !enabled}
          onClick={() => void action.run(window.takwed.chooseExportFolder,changed => changed ? 'settingsSaved' : 'folderCancelled')}>
          {t(action.busy ? 'working' : 'chooseFolder')}
        </Button>
        {folder.data && <Button disabled={action.busy}
          onClick={() => void action.run(window.takwed.resetExportFolder,'settingsSaved')}>{t('resetFolder')}</Button>}
      </div>
    </div>
    <SettingsFeedback feedback={action.feedback}/>
  </SettingsCard>
}

function Range({value,min,max,step=1,scale=1,unit='px',onChange,disabled,...props}: {
  id:string;value:number;min:number;max:number;step?:number;scale?:number;unit?:'px'|'%';disabled:boolean;onChange:(value:number)=>void
}) {
  const {i18n} = useTranslation()
  const format = new Intl.NumberFormat(i18n.language,{maximumFractionDigits:1})
  const t = useText()
  const text = t(unit === 'px' ? 'pixelsValue' : 'percentValue',{value:format.format(value * scale)})
  return <span className="settings-range">
    <input {...props} type="range" min={min} max={max} step={step} value={value} disabled={disabled}
      aria-valuetext={text} onChange={event => onChange(event.target.valueAsNumber)}/>
    <output htmlFor={props.id} aria-hidden="true">{text}</output>
  </span>
}

export function CaptureForm({settings,defaults,busy,save}:FormProps) {
  const draft = useDraft(settings.captureDefaults)
  const {value} = draft
  return <SettingsCard title="captureOptions" description="captureOptionsHelp">
    <form onSubmit={event => {
      event.preventDefault()
      if (draft.dirty && !busy) void save({captureDefaults:value}).then(result => {if (result?.ok) draft.discard()})
    }}>
      <div className="settings-capture-preview" aria-hidden="true" style={{'--capture-dim':value.dim,'--capture-border':value.border} as CSSProperties}>
        <span/>
      </div>
      <Field label="overlayDim"
        reset={defaults && value.dim !== defaults.captureDefaults.dim &&
          <ResetButton label="overlayDim" disabled={busy} onClick={() => draft.setDraft({...value,dim:defaults.captureDefaults.dim})}/>}
        control={attrs => <Range {...attrs} disabled={busy} value={value.dim} min={.15} max={.85} step={.01} scale={100} unit="%"
          onChange={dim => draft.setDraft({...value,dim})}/>}/>
      <Field label="selectionBorder"
        reset={defaults && value.border !== defaults.captureDefaults.border &&
          <ResetButton label="selectionBorder" disabled={busy} onClick={() => draft.setDraft({...value,border:defaults.captureDefaults.border})}/>}
        control={attrs => <input {...attrs} type="color" disabled={busy} value={value.border}
          onChange={event => draft.setDraft({...value,border:event.target.value})}/>}/>
      <Field label="dragThreshold" description="dragThresholdHelp"
        reset={defaults && value.threshold !== defaults.captureDefaults.threshold &&
          <ResetButton label="dragThreshold" disabled={busy} onClick={() => draft.setDraft({...value,threshold:defaults.captureDefaults.threshold})}/>}
        control={attrs => <Range {...attrs} disabled={busy} value={value.threshold} min={2} max={18}
          onChange={threshold => draft.setDraft({...value,threshold})}/>}/>
      <DraftActions dirty={draft.dirty} busy={busy} cancel={draft.discard}/>
    </form>
  </SettingsCard>
}

export const settingsEditorTools = ['pen','arrow','line','rectangle','ellipse','highlighter','text','textStroke'] as const
export type SettingsEditorTool = (typeof settingsEditorTools)[number]
type Tool = SettingsEditorTool

function StrokePreview({tool,style}: {tool:Exclude<Tool,'text'|'textStroke'>;style:EditorDefaults['pen']}) {
  return <svg viewBox="0 0 280 80" aria-hidden="true">
    <g fill="none" stroke={style.color} opacity={style.opacity} strokeWidth={Math.min(30,style.width)}
      strokeLinecap="round" strokeLinejoin="round">
      {tool === 'rectangle' ? <rect x="66" y="18" width="152" height="44" rx="3"/>
        : tool === 'ellipse' ? <ellipse cx="140" cy="40" rx="78" ry="22"/>
        : tool === 'arrow' ? <path d="M48 40H230m-20 -16 20 16 -20 16"/>
        : tool === 'line' ? <path d="M48 55 230 25"/>
        : tool === 'highlighter' ? <path d="M50 44Q132 34 230 42"/>
        : <path d="M46 53 Q96 11 141 37 T231 25"/>}
    </g>
  </svg>
}

export function EditorDefaultsForm({settings,defaults,busy,save,requestedTool}:FormProps & {requestedTool?:{value:Tool}}) {
  const t = useText()
  const draft = useDraft(settings.editorDefaults)
  const [selection,setSelection] = useState<{value:Tool;request?:{value:Tool}}>({value:'pen'})
  const tool = selection.request === requestedTool ? selection.value : requestedTool?.value ?? 'pen'
  const {value} = draft
  const text = value.text
  const shape = tool !== 'text' && tool !== 'textStroke' ? value[tool] : undefined
  const baseText = defaults?.editorDefaults.text
  const baseShape = defaults && tool !== 'text' && tool !== 'textStroke' ? defaults.editorDefaults[tool] : undefined
  function setText(patch:Partial<EditorDefaults['text']>) {
    draft.setDraft({...value,text:{...text,...patch}})
  }
  function setShape(patch:Partial<EditorDefaults['pen']>) {
    if (shape) draft.setDraft({...value,[tool]:{...shape,...patch}})
  }
  function resetProperty<T>(label:Message,current:T,base:T|undefined,change:(value:T)=>void) {
    return base !== undefined && current !== base &&
      <ResetButton label={label} disabled={busy} onClick={() => change(base)}/>
  }
  function resetTool() {
    if (!defaults) return
    const base = defaults.editorDefaults
    if (tool === 'textStroke') setText({stroke:base.text.stroke,strokeWidth:base.text.strokeWidth})
    else if (tool === 'text') setText({color:base.text.color,size:base.text.size,weight:base.text.weight})
    else draft.setDraft({...value,[tool]:base[tool]})
  }
  const toolChanged = defaults && (tool === 'textStroke'
    ? text.stroke !== defaults.editorDefaults.text.stroke || text.strokeWidth !== defaults.editorDefaults.text.strokeWidth
    : tool === 'text' ? text.color !== defaults.editorDefaults.text.color || text.size !== defaults.editorDefaults.text.size ||
      text.weight !== defaults.editorDefaults.text.weight
      : JSON.stringify(value[tool]) !== JSON.stringify(defaults.editorDefaults[tool]))
  return <SettingsCard title="editorDefaults" description="editorDefaultsHelp">
    <form onSubmit={event => {
      event.preventDefault()
      if (draft.dirty && !busy) void save({editorDefaults:value}).then(result => {if (result?.ok) draft.discard()})
    }}>
      <Field label="editorTool" reset={toolChanged &&
        <ResetButton label={tool} disabled={busy} onClick={resetTool}/>}
        control={attrs => <SettingsSelect {...attrs} disabled={busy} value={tool}
          options={settingsEditorTools.map(value => ({value,label:t(value)}))} onChange={value => setSelection({value,request:requestedTool})}/>}/>
      <div className="settings-tool-preview" aria-hidden="true">
        {tool === 'text' || tool === 'textStroke'
          ? <span style={{color:text.color,fontWeight:text.weight,fontSize:Math.min(44,text.size),WebkitTextStroke:text.strokeWidth+'px '+text.stroke}}>
            {t('editorSample')}
          </span>
          : <StrokePreview tool={tool} style={value[tool]}/>}
      </div>
      <Field label={tool === 'textStroke' ? 'strokeColor' : 'color'}
        reset={tool === 'textStroke' ? resetProperty('strokeColor',text.stroke,baseText?.stroke,stroke => setText({stroke}))
          : tool === 'text' ? resetProperty('color',text.color,baseText?.color,color => setText({color}))
          : resetProperty('color',value[tool].color,baseShape?.color,color => setShape({color}))}
        control={attrs => <input {...attrs} type="color" disabled={busy} value={shape?.color ?? (tool === 'textStroke' ? text.stroke : text.color)}
          onChange={event => {
            const color = event.target.value
            if (tool === 'textStroke') setText({stroke:color})
            else if (tool === 'text') setText({color})
            else setShape({color})
          }}/>}/>
      {tool === 'textStroke' ? <Field label="strokeWidth"
        reset={resetProperty('strokeWidth',text.strokeWidth,baseText?.strokeWidth,strokeWidth => setText({strokeWidth}))}
        control={attrs => <Range {...attrs} disabled={busy} value={text.strokeWidth}
          min={0} max={12} step={.5} onChange={strokeWidth => setText({strokeWidth})}/>}/>
        : tool === 'text' ? <>
          <Field label="size" reset={resetProperty('size',text.size,baseText?.size,size => setText({size}))}
            control={attrs => <Range {...attrs} disabled={busy} value={text.size} min={8} max={160} onChange={size => setText({size})}/>}/>
          <Field label="fontWeight" reset={resetProperty('fontWeight',text.weight,baseText?.weight,weight => setText({weight}))}
            control={attrs => <SettingsSelect {...attrs} disabled={busy} value={text.weight}
            options={[{value:'400',label:t('regular')},{value:'600',label:t('semibold')},{value:'700',label:t('bold')}]}
            onChange={weight => setText({weight})}/>}/>
        </> : <>
          <Field label="width" reset={resetProperty('width',value[tool].width,baseShape?.width,width => setShape({width}))}
            control={attrs => <Range {...attrs} disabled={busy} value={value[tool].width} min={1} max={100} onChange={width => setShape({width})}/>}/>
          <Field label="opacity" reset={resetProperty('opacity',value[tool].opacity,baseShape?.opacity,opacity => setShape({opacity}))}
            control={attrs => <Range {...attrs} disabled={busy} value={value[tool].opacity} min={.05} max={1} step={.01} scale={100} unit="%"
              onChange={opacity => setShape({opacity})}/>}/>
        </>}
      <DraftActions dirty={draft.dirty} busy={busy} cancel={draft.discard}>
        {defaults && JSON.stringify(value) !== JSON.stringify(defaults.editorDefaults) &&
          <Button disabled={busy} onClick={() => draft.setDraft(defaults.editorDefaults)}>{t('resetAllTools')}</Button>}
      </DraftActions>
    </form>
  </SettingsCard>
}
