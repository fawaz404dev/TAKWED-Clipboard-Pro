import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import * as Modal from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { AppWindow, CheckCircle2, CircleAlert, Minus, Square, X, type LucideIcon } from 'lucide-react'
import type { Result } from '../../contracts/errors'
import icon from '../../assets/brand/app-icon-64.png'
import type { Message } from './i18n'
import { useText } from './i18n'

export function readResult<T>(result: Result<T>) {
  if (!result.ok) throw new Error(result.error.messageKey)
  return result.data
}

export const DeskNotice = createContext<(key: string, error?: boolean) => void>(() => undefined)
export const PopupGeneration = createContext<number | undefined>(undefined)
export type ActionOutcome = Result<unknown> | {ok:true} | {ok:false;messageKey:string}

function actionError(error:unknown) {
  return error instanceof Error && error.message.startsWith('errors.') ? error.message : 'errors.INTERNAL_ERROR'
}

export function useAction() {
  const notify = useContext(DeskNotice)
  const [busy, setBusy] = useState(false)
  const [error,setError] = useState<string>()
  const inFlight = useRef(false)
  const run = useCallback(async <T,>(work: () => Promise<Result<T>>, success?: Message | ((value: T) => Message)) => {
    if (inFlight.current) return {ok:false as const,messageKey:'desktop.working'}
    inFlight.current = true
    setBusy(true)
    setError(undefined)
    try {
      const data = readResult(await work())
      if (success) notify('desktop.' + (typeof success === 'string' ? success : success(data)))
      return {ok:true as const, data}
    } catch (error) {
      const messageKey=actionError(error)
      setError(messageKey)
      notify(messageKey,true)
      return {ok:false as const,messageKey}
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  },[notify])
  return { busy, run, notify, error }
}

export function ActionError({messageKey}:{messageKey?:string}) {
  const {t}=useTranslation()
  return messageKey ? <p className="action-error" role="alert"><CircleAlert size={17} aria-hidden="true"/>{t(messageKey)}</p> : null
}

export function Button({ icon: Icon, children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> &
  { icon?: LucideIcon; ref?: React.Ref<HTMLButtonElement> }) {
  return <button type="button" className={'button ' + className} {...props}>
    {Icon && <Icon size={17} aria-hidden="true" />}{children}
  </button>
}

export function Titlebar({ label, close, compact = false, actions }: {
  label?: Message; close?: () => void; compact?: boolean; actions?:ReactNode
}) {
  const t = useText()
  const [maximized, setMaximized] = useState(false)
  useEffect(() => {
    if (compact) return
    void window.takwed.maximized().then(result => { if (result.ok) setMaximized(result.data) })
    return window.takwed.onMaximized(setMaximized)
  }, [compact])
  return <header className="titlebar">
    <span className="titlebar-brand"><img src={icon} alt="" /><b>TAKWED</b><span>Clipboard Pro</span></span>
    {label && <span className="titlebar-section">{t(label)}</span>}
    <div className="window-controls" role="group" aria-label={t('windowControls')}>
      {actions}
      {!compact && <>
        <Button icon={Minus} aria-label={t('minimize')} title={t('minimize')} onClick={() => void window.takwed.windowAction('minimize')} />
        <Button icon={maximized ? AppWindow : Square} aria-label={t(maximized ? 'restoreWindow' : 'maximize')}
          title={t(maximized ? 'restoreWindow' : 'maximize')} onClick={() => void window.takwed.windowAction('maximize')} />
      </>}
      <Button className="window-close" icon={X} aria-label={t('close')} title={t('close')}
        onClick={close ?? (() => void window.takwed.windowAction('close'))} />
    </div>
  </header>
}

export function Empty({ icon: Icon, title, body }: { icon: LucideIcon; title: Message; body?: Message }) {
  const t = useText()
  return <div className="empty">
    <div className="empty-icon"><Icon size={30} aria-hidden="true" /></div>
    <h2>{t(title)}</h2>{body && <p>{t(body)}</p>}
  </div>
}

export function Heading({ title, description, children }: { title: Message; description?: Message; children?: ReactNode }) {
  const t = useText()
  return <header className="page-heading">
    <div><h1>{t(title)}</h1>{description && <p>{t(description)}</p>}</div>
    {children && <div className="actions toolbar-actions">{children}</div>}
  </header>
}

export function Sheet({ title, description, close, busy = false, children, className = '', icon: Icon }: {
  title: Message; description?: Message; close?: () => void; busy?:boolean; children: ReactNode; className?:string; icon?:LucideIcon
}) {
  const t = useText()
  const previousFocus = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null)
  const generation = useContext(PopupGeneration)
  useEffect(() => {
    if (generation === undefined) return
    void window.takwed.popupInteraction({generation,active:true})
    return () => {void window.takwed.popupInteraction({generation,active:false})}
  },[generation])
  return <Modal.Root open onOpenChange={open => { if (!open && !busy) close?.() }}>
    <Modal.Portal>
      <Modal.Overlay className="modal-backdrop" />
    <Modal.Content className={'modal '+className} aria-busy={busy || undefined} onOpenAutoFocus={event => {
        const initial = event.currentTarget instanceof HTMLElement
          ? event.currentTarget.querySelector<HTMLElement>('[data-initial-focus]') : null
        if (initial) {
          event.preventDefault()
          initial.focus()
        }
      }} onCloseAutoFocus={event => {
        if (previousFocus.current?.isConnected) {
          event.preventDefault()
          previousFocus.current.focus({preventScroll:true})
        }
      }} onEscapeKeyDown={event => {if (!close || busy) event.preventDefault()}}
        onPointerDownOutside={event => {if (!close || busy) event.preventDefault()}}>
        <header className="modal-titlebar">
          <Modal.Title>{Icon && <Icon aria-hidden="true"/>}{t(title)}</Modal.Title>
          {close && <Modal.Close asChild><Button icon={X} className="modal-close" disabled={busy} aria-label={t('close')} title={t('close')} /></Modal.Close>}
        </header>
        <div className="modal-body">
          <Modal.Description className={description ? 'modal-description' : 'sr-only'}>{t(description ?? title)}</Modal.Description>
          {children}
        </div>
      </Modal.Content>
    </Modal.Portal>
  </Modal.Root>
}

export function Confirm({ title, description, action, danger, close }: {
  title: Message; description: Message; action: () => void | ActionOutcome | Promise<void | ActionOutcome>; danger?: boolean; close: () => void
}) {
  const t = useText()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<string>()
  const inFlight=useRef(false)
  async function submit() {
    if (inFlight.current) return
    inFlight.current=true
    setBusy(true)
    setError(undefined)
    try {
      const result=await action()
      if (!result || result.ok) close()
      else setError('messageKey' in result ? result.messageKey : result.error.messageKey)
    } catch (error) {
      setError(actionError(error))
    } finally {
      inFlight.current=false
      setBusy(false)
    }
  }
  return <Sheet title={title} description={description} close={close} busy={busy}>
    <ActionError messageKey={error}/>
    <div className="dialog-actions">
      <Button data-initial-focus={danger || undefined} disabled={busy} onClick={close}>{t('cancel')}</Button>
      <Button disabled={busy} className={danger ? 'danger' : 'primary'} onClick={() => void submit()}>
        {t(busy ? 'working' : 'confirm')}
      </Button>
    </div>
  </Sheet>
}

export function Notification({ value, dismiss, seconds = 6 }: {
  value: { key: string; error: boolean }; dismiss: () => void; seconds?: number
}) {
  const { t } = useTranslation()
  const tr = useText()
  const [hovered,setHovered] = useState(false)
  const [focused,setFocused] = useState(false)
  useEffect(() => {
    if (hovered || focused) return
    const timer = window.setTimeout(dismiss, seconds * 1000)
    return () => clearTimeout(timer)
  },[value,dismiss,seconds,hovered,focused])
  const Icon = value.error ? CircleAlert : CheckCircle2
  return <div className={'toast ' + (value.error ? 'toast-error' : '')} role={value.error ? 'alert' : 'status'}
    onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
    }}>
    <Icon size={20} aria-hidden="true"/><span>{t(value.key)}</span>
    <Button icon={X} aria-label={tr('dismiss')} onClick={dismiss} />
  </div>
}

export function DateValue({ value }: { value: string | number }) {
  const { t,i18n } = useTranslation()
  const date = new Date(value)
  if (!Number.isFinite(date.valueOf())) return <span className="muted">{t('desktop.unavailable')}</span>
  return <time dateTime={date.toISOString()}>
    {new Intl.DateTimeFormat(i18n.language,{ dateStyle:'medium', timeStyle:'short' }).format(date)}
  </time>
}

