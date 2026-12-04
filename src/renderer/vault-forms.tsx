import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, KeyRound, LockKeyhole, ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Result } from '../../contracts/errors'
import { vaultResetPhrases } from '../shared/api'
import type { CredentialSummary } from '../shared/model'
import { type Message, useText } from './i18n'
import { ActionError, Button, Sheet, useAction } from './ui'
import './vault.css'

type PinMode = 'setup'|'unlock'|'change'
type PinFieldName = 'current'|'pin'|'confirmation'
const pinFormat = /^(?:[0-9]{4}|[0-9]{6})$/

export function VaultPinDialog({mode,close,complete,request,intent,success}:{
  mode:PinMode;close:()=>void;complete:(data:unknown)=>void;request?:(pin:string)=>Promise<Result<unknown>>
  intent?:{label:Message;title:string};success?:Message
}) {
  const t=useText()
  const {run,busy,error}=useAction()
  const [issues,setIssues]=useState<Partial<Record<PinFieldName,Message>>>({})
  const first=mode === 'change' ? 'current' : 'pin'
  const title=mode === 'setup' ? 'setupPin' : mode === 'change' ? 'changePin' : 'unlock'

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form=event.currentTarget
    const fields=new FormData(form)
    const value=(name:PinFieldName) => String(fields.get(name) ?? '')
    const pin=value('pin')
    const current=value('current')
    const confirmation=value('confirmation')
    const invalid:Partial<Record<PinFieldName,Message>>={}
    if (mode === 'change' && !pinFormat.test(current)) invalid.current='vaultPinFormat'
    if (!pinFormat.test(pin)) invalid.pin='vaultPinFormat'
    if (mode !== 'unlock' && pin !== confirmation) invalid.confirmation='vaultPinMismatch'
    setIssues(invalid)
    const firstInvalid=Object.keys(invalid)[0]
    if (firstInvalid) {
      form.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }
    for (const field of form.querySelectorAll('input')) field.value=''
    const result=await run(() => {
      if (mode === 'setup') return window.takwed.vaultSetup({pin,confirmation})
      if (mode === 'change') return window.takwed.changePin({current,next:pin,confirmation})
      return (request ?? window.takwed.vaultUnlock)(pin)
    },success ?? (mode === 'change' ? 'saved' : undefined))
    if (result.ok) complete(result.data)
    else form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus()
  }

  function field(name:PinFieldName,label:Message) {
    const issue=issues[name]
    return <div className="vault-form-field">
      <label>{t(label)}
        <input name={name} dir="ltr" type="password" autoComplete="off" inputMode="numeric" maxLength={6} required readOnly={busy}
          data-initial-focus={name===first ? '' : undefined} aria-invalid={!!issue}
          aria-describedby={issue ? 'vault-issue-'+name : undefined}
          onPaste={event => event.preventDefault()} onInput={() => {
            if (issue || (name === 'pin' && issues.confirmation)) {
              setIssues(current => ({...current,[name]:undefined,...(name === 'pin' ? {confirmation:undefined} : {})}))
            }
          }}/>
      </label>
      {issue && <small id={'vault-issue-'+name} className="vault-field-error" role="alert">{t(issue)}</small>}
    </div>
  }

  return <Sheet title={title} description={mode === 'change' ? 'vaultChangePinHelp' : 'pinHelp'}
    className="vault-sheet vault-pin-sheet" icon={LockKeyhole} busy={busy} close={close}>
    <form className="form vault-form" noValidate onSubmit={event => void submit(event)}>
      {intent && <p className="popup-intent"><span>{t(intent.label)}</span><bdi>{intent.title}</bdi></p>}
      {mode === 'change' && field('current','currentPin')}
      {field('pin',mode === 'change' ? 'newPin' : 'pin')}
      {mode !== 'unlock' && field('confirmation','confirmPin')}
      <ActionError messageKey={error}/>
      <div className="dialog-actions">
        <Button disabled={busy} onClick={close}>{t('cancel')}</Button>
        <Button type="submit" className="primary" disabled={busy}>{t(busy ? 'working' : mode === 'unlock' ? 'unlock' : 'save')}</Button>
      </div>
    </form>
  </Sheet>
}

export function CredentialDialog({credential,close}:{credential?:CredentialSummary;close:()=>void}) {
  const t=useText()
  const {run,busy,error}=useAction()
  const [visible,setVisible]=useState(false)
  const [issues,setIssues]=useState({title:false,password:false})
  const [pasteIssue,setPasteIssue]=useState<Message>()
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form=event.currentTarget
    const values=new FormData(form)
    const title=String(values.get('title') ?? '')
    const username=String(values.get('username') ?? '')
    const password=String(values.get('password') ?? '')
    const next={title:!title.trim(),password:!credential && !password}
    setIssues(next)
    if (next.title || next.password || pasteIssue) {
      form.querySelector<HTMLInputElement>(next.title ? '[name=title]' : '[name=password]')?.focus()
      return
    }
    setVisible(false)
    const result=await run(() => credential ? window.takwed.editCredential({
      id:credential.id,title,username,password:password || undefined,
    }) : window.takwed.createCredential({title,username,password}),'saved')
    if (result.ok) close()
  }
  const passwordLabel=t(credential ? 'replacePassword' : 'password')
  const VisibilityIcon=visible ? EyeOff : Eye
  return <Sheet title={credential ? 'editCredential' : 'newCredential'} description="vaultCredentialHelp"
    icon={KeyRound} className="vault-sheet" close={close} busy={busy}>
    <form className="form vault-form" noValidate onSubmit={event => void submit(event)}>
      <fieldset className="vault-form-group">
        <legend>{t('vaultCredentialIdentity')}</legend>
        <div className="vault-form-field">
          <label>{t('title')}
            <input name="title" dir="auto" maxLength={160} defaultValue={credential?.title} required data-initial-focus readOnly={busy}
              placeholder={t('vaultTitlePlaceholder')} aria-invalid={issues.title}
              aria-describedby={issues.title ? 'vault-title-error' : undefined}
              onInput={() => {if (issues.title) setIssues(current => ({...current,title:false}))}}/>
          </label>
          {issues.title && <small className="vault-field-error" id="vault-title-error" role="alert">{t('vaultRequired')}</small>}
        </div>
        <label>{t('username')}
          <input name="username" dir="auto" maxLength={500} defaultValue={credential?.username ?? ''} readOnly={busy}
            placeholder={t('vaultUsernamePlaceholder')} autoComplete="off"/>
        </label>
      </fieldset>
      <fieldset className="vault-form-group">
        <legend>{t('vaultPasswordField')}</legend>
        <label htmlFor="vault-password">{passwordLabel}</label>
        <div className="vault-password-input">
          <input id="vault-password" name="password" dir="ltr" type={visible ? 'text' : 'password'} readOnly={busy}
            maxLength={8192} autoComplete="new-password" required={!credential} aria-invalid={issues.password || !!pasteIssue}
            aria-describedby={issues.password || pasteIssue ? 'vault-password-error' : credential ? 'vault-password-help' : undefined}
            onPaste={event => {
              const text=event.clipboardData.getData('text')
              const field=event.currentTarget
              const replaced=(field.selectionEnd ?? 0)-(field.selectionStart ?? 0)
              const error=/[\r\n]/.test(text) ? 'vaultPasswordLineBreak'
                : field.value.length-replaced+text.length>8192 ? 'vaultPasswordLimit' : undefined
              if (error) {event.preventDefault();setPasteIssue(error)}
            }}
            onInput={() => {
              setPasteIssue(undefined)
              if (issues.password) setIssues(current => ({...current,password:false}))
            }}/>
          <Button icon={VisibilityIcon} disabled={busy} aria-label={t(visible ? 'hidePassword' : 'showDraftPassword')}
            title={t(visible ? 'hidePassword' : 'showDraftPassword')} onClick={() => setVisible(value => !value)}/>
        </div>
        {(issues.password || pasteIssue) && <small className="vault-field-error" id="vault-password-error" role="alert">
          {t(pasteIssue ?? 'vaultRequired')}
        </small>}
        {credential && <small id="vault-password-help">{t('vaultPasswordUnchanged')}</small>}
      </fieldset>
      <ActionError messageKey={error}/>
      <div className="dialog-actions"><Button disabled={busy} onClick={close}>{t('cancel')}</Button>
        <Button type="submit" className="primary" disabled={busy}>{t(busy ? 'working' : 'save')}</Button></div>
    </form>
  </Sheet>
}

export function VaultResetDialog({close}:{close:()=>void}) {
  const t=useText()
  const {i18n}=useTranslation()
  const phrase=vaultResetPhrases[i18n.resolvedLanguage === 'ar-EG' ? 'ar-EG' : 'en-US']
  const {run,busy,error}=useAction()
  const [input,setInput]=useState('')
  return <Sheet title="resetVault" description="resetPrompt" icon={ShieldAlert} className="vault-sheet vault-reset-sheet" close={close} busy={busy}>
    <form className="form vault-form" onSubmit={event => {
      event.preventDefault()
      if (input !== phrase || busy) return
      void run(() => window.takwed.resetVault({confirmed:true,phrase}),'done').then(result => {if (result.ok) close()})
    }}>
      <p className="vault-reset-instruction">{t('vaultResetInstruction')} <bdi className="vault-reset-phrase">{phrase}</bdi></p>
      <label>{t('vaultResetConfirmation')}
        <input value={input} dir="auto" autoComplete="off" spellCheck={false} maxLength={64}
          onChange={event => setInput(event.currentTarget.value)}/>
      </label>
      <ActionError messageKey={error}/>
      <div className="dialog-actions"><Button disabled={busy} onClick={close} data-initial-focus>{t('cancel')}</Button>
        <Button type="submit" className="danger" disabled={busy || input !== phrase}>{t(busy ? 'working' : 'confirm')}</Button></div>
    </form>
  </Sheet>
}
