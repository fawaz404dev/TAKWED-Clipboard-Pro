import { useId, useRef, useState, type ReactNode } from 'react'
import { Check, CircleAlert, RotateCcw } from 'lucide-react'
import { NativeSelect } from './toolbar'
import { useTranslation } from 'react-i18next'
import type { Result } from '../../contracts/errors'
import type { Message } from './i18n'
import { useText } from './i18n'
import { Button, Sheet } from './ui'

export function useSettingsAction() {
  const inFlight = useRef(false)
  const [busy,setBusy] = useState(false)
  const [feedback,setFeedback] = useState<{key:string;error:boolean}>()
  async function run<T>(work: () => Promise<Result<T>>, success?:Message | ((data:T) => Message | undefined)) {
    if (inFlight.current) return undefined
    inFlight.current = true
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
    setBusy(true)
    setFeedback(undefined)
    try {
      const result = await work()
      if (!result.ok) setFeedback({key:result.error.messageKey,error:true})
      else {
        const message = typeof success === 'function' ? success(result.data) : success
        if (message) setFeedback({key:'desktop.' + message,error:false})
      }
      return result
    } catch {
      setFeedback({key:'errors.INTERNAL_ERROR',error:true})
      return undefined
    } finally {
      inFlight.current = false
      setBusy(false)
      requestAnimationFrame(() => {
        if (document.activeElement === document.body && trigger?.isConnected && trigger.getClientRects().length) {
          trigger.focus({preventScroll:true})
        }
      })
    }
  }
  return {busy,feedback,run,clear:() => setFeedback(undefined)}
}

export function SettingsFeedback({feedback}: {feedback?:{key:string;error:boolean}}) {
  const {t} = useTranslation()
  if (!feedback) return null
  const Icon = feedback.error ? CircleAlert : Check
  return <p className={'settings-feedback ' + (feedback.error ? 'is-error' : '')}
    role={feedback.error ? 'alert' : 'status'}><Icon size={16} aria-hidden="true"/>{t(feedback.key)}</p>
}

export function SettingsCard({title,description,children}: {title:Message;description?:Message;children:ReactNode}) {
  const t = useText()
  return <section className="settings-card">
    <header><h3>{t(title)}</h3>{description && <p>{t(description)}</p>}</header>
    {children}
  </section>
}

export function ResetButton({label,disabled,onClick}: {label:Message;disabled?:boolean;onClick:()=>void}) {
  const t = useText()
  const name = t('resetSetting',{setting:t(label)})
  return <Button className="settings-icon-button" icon={RotateCcw} aria-label={name} title={name}
    disabled={disabled} onClick={onClick}/>
}

export function Field({label,description,error,control,reset}: {
  label:Message;description?:Message;error?:Message;reset?:ReactNode
  control:(attributes:{id:string;'aria-describedby'?:string;'aria-invalid'?:true}) => ReactNode
}) {
  const t = useText()
  const id = useId()
  return <div className="settings-row" id={'setting-' + label}>
    <div className="settings-copy">
      <label htmlFor={id}>{t(label)}</label>
      {description && <p id={id+'-help'}>{t(description)}</p>}
      {error && <p id={id+'-error'} className="settings-inline-error">{t(error)}</p>}
    </div>
    <div className="settings-value">
      {control({id,'aria-describedby':[description && id+'-help',error && id+'-error'].filter(Boolean).join(' ') || undefined,
        'aria-invalid':error ? true : undefined})}
      {reset}
    </div>
  </div>
}

export function Switch({label,description,checked,disabled,onChange,reset}: {
  label:Message;description?:Message;checked:boolean;disabled?:boolean;onChange:(checked:boolean)=>void;reset?:ReactNode
}) {
  const t = useText()
  const help = useId()
  return <div className="settings-switch-row" id={'setting-' + label}>
    <label className="settings-row">
      <span className="settings-copy"><strong>{t(label)}</strong>{description && <small id={help}>{t(description)}</small>}</span>
      <span className="settings-switch">
        <input type="checkbox" role="switch" aria-label={t(label)} aria-describedby={description ? help : undefined}
          checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)}/>
        <span className="settings-switch-track" aria-hidden="true"/>
      </span>
    </label>
    {reset}
  </div>
}

export function SettingsSelect<T extends string>({value,options,onChange,...props}: {
  id?:string; value:T; options:ReadonlyArray<{value:T;label:string}>; disabled?:boolean
  onChange:(value:T)=>void
}) {
  return <NativeSelect {...props} value={value} onChange={event => onChange(event.currentTarget.value as T)}>
    {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </NativeSelect>
}

export function DraftActions({dirty,busy,valid=true,cancel,children}: {
  dirty:boolean;busy:boolean;valid?:boolean;cancel:()=>void;children?:ReactNode
}) {
  const t = useText()
  return <div className="settings-form-footer">
    <span role="status" className={dirty ? 'settings-unsaved' : 'muted'}>
      {t(dirty ? (valid ? 'settingsUnsaved' : 'settingsInvalid') : 'settingsNoChanges')}
    </span>
    {children}
    <Button disabled={!dirty || busy} onClick={cancel}>{t('discardChanges')}</Button>
    <Button type="submit" className="primary" disabled={!dirty || busy || !valid}>{t(busy ? 'working' : 'save')}</Button>
  </div>
}

export function SettingsConfirm({title,description,children,danger,busy,close,confirm}: {
  title:Message;description:Message;children?:ReactNode;danger?:boolean;busy:boolean;close:()=>void;confirm:()=>void
}) {
  const t = useText()
  return <Sheet title={title} description={description} busy={busy} close={close}>
    {children}
    <div className="dialog-actions">
      <Button data-initial-focus={danger || undefined} disabled={busy} onClick={close}>{t('cancel')}</Button>
      <Button className={danger ? 'danger' : 'primary'} disabled={busy} onClick={confirm}>{t(busy ? 'working' : 'confirm')}</Button>
    </div>
  </Sheet>
}
