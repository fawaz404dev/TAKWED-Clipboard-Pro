import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Camera, Check, CheckCircle2, Copy, ExternalLink, TriangleAlert } from 'lucide-react'
import brand from '../../config/brand-tokens.json'
import type { UploadResult } from '../shared/api'
import { type Attributes, rectTools, type Tool } from './editor-annotations'
import { Button, Sheet, useAction } from './ui'
import { NativeSelect } from './toolbar'
import { type Message, useText } from './i18n'

const fonts=[...brand.typography.editorEnglish,...brand.typography.editorArabic]
const colors=['#ffffff','#061932','#087af4','#10cefc','#fd9705','#7d3fef','#06b674','#b42318']
const zoomSteps=[.5,.75,1,1.25,1.5,2]

function EditorColor({label,value,recent,onValue,commit}:{
  label:Message;value:string;recent:string[];onValue:(value:string,commit:boolean)=>void;commit:()=>void
}) {
  const t=useText()
  const [raw,setRaw]=useState<string>()
  const [invalid,setInvalid]=useState(false)
  function accept() {
    if (raw === undefined) return
    const next=raw.trim().replace(/^#/,'')
    if (/^[a-f0-9]{6}$/i.test(next)) {
      onValue('#'+next.toLowerCase(),true)
      setRaw(undefined)
      setInvalid(false)
    } else setInvalid(true)
  }
  return <fieldset className="editor-color">
    <legend>{t(label)}</legend>
    <div className="editor-color-fields">
      <input type="color" aria-label={t(label)} value={value} onChange={event => onValue(event.target.value,false)}
        onBlur={commit}/>
      <input type="text" dir="ltr" aria-label={t(label)+' HEX'} value={raw ?? value} maxLength={7}
        spellCheck={false} aria-invalid={invalid} onChange={event => {
          setRaw(event.target.value)
          setInvalid(false)
          if (/^#[a-f\d]{6}$/i.test(event.target.value)) onValue(event.target.value.toLowerCase(),false)
        }}
        onBlur={accept} onKeyDown={(event:KeyboardEvent) => {
          if (event.key === 'Enter') {event.preventDefault();accept()}
          if (event.key === 'Escape') {setRaw(undefined);setInvalid(false)}
        }}/>
    </div>
    {invalid && <small role="alert">{t('invalidHex')}</small>}
    <div className="editor-swatches" role="group" aria-label={t('presetColors')}>
      {colors.map(color => <button type="button" key={color} aria-label={color} title={color} aria-pressed={value.toLowerCase()===color}
        style={{backgroundColor:color}} onClick={() => {setRaw(undefined);setInvalid(false);onValue(color,true)}}/>)}
    </div>
    {!!recent.length && <div className="editor-swatches" role="group" aria-label={t('recentColors')}>
      {recent.map(color => <button type="button" key={color} aria-label={color} title={color}
        style={{backgroundColor:color}} onClick={() => {setRaw(undefined);setInvalid(false);onValue(color,true)}}/>)}
    </div>}
  </fieldset>
}

export function EditorProperties({tool,attrs,zoom,fit,recent,disabled,setZoom,edit,commit,remember}:{
  tool:Tool;attrs:Attributes;zoom:number;fit:number;recent:string[];disabled:boolean;
  setZoom:(value:number)=>void;edit:<K extends keyof Attributes>(key:K,value:Attributes[K],commit?:boolean)=>void;
  commit:()=>void;remember:(color:string)=>void;
}) {
  const t=useText()
  const ratio=new Intl.NumberFormat(document.documentElement.lang,{style:'percent',maximumFractionDigits:0})
  const amount=new Intl.NumberFormat(document.documentElement.lang,{maximumFractionDigits:2})
  const rangesId=useId()
  function slider(key:'width'|'opacity'|'fillOpacity'|'headSize'|'strokeWidth'|'spacing',label:Message,min:number,max:number,step:number) {
    const value=(key === 'opacity' || key === 'fillOpacity' ? ratio : amount).format(attrs[key])
    const id=rangesId+'-'+key
    return <div className="editor-range">
      <div className="editor-range-caption"><label htmlFor={id}>{t(label)}</label><output htmlFor={id} aria-hidden="true">{value}</output></div>
      <input id={id} type="range" min={min} max={max} step={step} value={attrs[key]} aria-valuetext={value}
        onChange={event => edit(key,event.target.valueAsNumber,false)} onBlur={commit} onPointerUp={commit} onKeyUp={commit}/>
    </div>
  }
  function color(key:'color'|'fill'|'stroke',label:Message) {
    return <EditorColor key={tool+key} label={label} value={attrs[key]} recent={recent}
      onValue={(value,end) => {edit(key,value,end);if (end) remember(value)}} commit={() => {commit();remember(attrs[key])}}/>
  }
  return <aside className="editor-properties">
    <h2>{t('properties')}</h2>
    <fieldset className="editor-fields form" disabled={disabled}>
      <label>{t('zoom')}
        <NativeSelect value={zoom} onChange={event => setZoom(Number(event.target.value))}>
          <option value={0}>{t('fitCanvas',{zoom:ratio.format(fit)})}</option>
          {zoomSteps.map(step => <option value={step} key={step}>{ratio.format(step)}</option>)}
        </NativeSelect>
      </label>
      <small>{t('panHelp')}</small>
      {tool !== 'selector' && <>
        <h3>{t(tool)}</h3>
        {color('color',tool === 'text' ? 'textColor' : 'strokeColor')}
        {tool !== 'text' && slider('width','width',1,100,1)}
        {slider('opacity','opacity',.05,1,.05)}
        {rectTools.has(tool) && <>
          {color('fill','fillColor')}
          {slider('fillOpacity','fillOpacity',0,1,.05)}
        </>}
        {tool === 'arrow' && slider('headSize','headSize',4,128,1)}
        {tool === 'line' && <label className="toggle-line">{t('dashLine')}
          <input type="checkbox" checked={attrs.dashed} onChange={event => edit('dashed',event.target.checked)}/>
        </label>}
        {tool === 'text' && <>
          <label>{t('font')}<NativeSelect dir="ltr" value={attrs.font} onChange={event => edit('font',event.target.value)}>
            {fonts.map(font => <option key={font}>{font}</option>)}
          </NativeSelect></label>
          <label>{t('size')}<input type="number" min={8} max={160} value={attrs.size} onChange={event => {
            if (Number.isFinite(event.target.valueAsNumber)) edit('size',Math.min(160,Math.max(8,event.target.valueAsNumber)),false)
          }} onBlur={commit} onKeyUp={event => {if (event.key === 'Enter') commit()}}/></label>
          <label>{t('fontWeight')}<NativeSelect value={attrs.weight} onChange={event => edit('weight',event.target.value)}>
            <option value="400">{t('regular')}</option><option value="600">600</option><option value="700">{t('bold')}</option>
          </NativeSelect></label>
          <label>{t('align')}<NativeSelect value={attrs.align} onChange={event => edit('align',event.target.value as Attributes['align'])}>
            {(['left','center','right'] as const).map(key => <option key={key} value={key}>{t(key)}</option>)}
          </NativeSelect></label>
          <label>{t('direction')}<NativeSelect dir="ltr" value={attrs.direction} onChange={event => edit('direction',event.target.value as Attributes['direction'])}>
            <option value="ltr">LTR</option><option value="rtl">RTL</option>
          </NativeSelect></label>
          {slider('spacing','lineSpacing',.8,2.5,.05)}
          {slider('strokeWidth','outline',0,12,.5)}
          {color('stroke','outlineColor')}
        </>}
      </>}
    </fieldset>
  </aside>
}

export function UploadComplete({result,close,next,onCopy}:{
  result:UploadResult;close:()=>void;next:()=>Promise<unknown>;onCopy:(copied:boolean)=>void;
}) {
  const t=useText()
  const actions=useAction()
  const linkId=useId()
  const pending=useRef(false)
  const copy=result.copied ? 'copied' : 'failed'
  const Copied=copy==='copied' ? Check : TriangleAlert
  return <Sheet title="uploadSuccess" description="uploadSuccessInfo" close={close} busy={actions.busy}>
    <div className="upload-success-icon" aria-hidden="true"><CheckCircle2 size={27}/></div>
    <div className="form upload-link-field">
      <label htmlFor={linkId}>{t('shareLink')}</label>
      <div className="upload-link-row">
        <input id={linkId} readOnly dir="ltr" value={result.page} data-initial-focus
          onFocus={event => event.currentTarget.select()}/>
        <Button icon={copy === 'copied' ? Check : Copy} title={t('copyLink')} disabled={actions.busy} onClick={() => {
          if (pending.current) return
          pending.current=true
          void actions.run(() => window.takwed.editorUploadLink({id:result.uploadId,mode:'copy'}))
            .then(response => onCopy(response.ok))
            .finally(() => {pending.current=false})
        }}>{t('copyLink')}</Button>
      </div>
    </div>
    <p className={'upload-copy-status '+copy} role="status">
      <Copied size={17} aria-hidden="true"/>{t(copy==='copied' ? 'linkCopied' : 'linkCopyFailed')}
    </p>
    <div className="dialog-actions">
      <Button disabled={actions.busy} onClick={close}>{t('returnEditor')}</Button>
      <Button icon={ExternalLink} disabled={actions.busy} onClick={() => void actions.run(() =>
        window.takwed.editorUploadLink({id:result.uploadId,mode:'open'}))}>{t('openLink')}</Button>
      <Button icon={Camera} className="primary" disabled={actions.busy} onClick={() => void next()}>{t('captureAnother')}</Button>
    </div>
  </Sheet>
}
