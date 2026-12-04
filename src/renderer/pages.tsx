import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Archive, Bell, CloudUpload, Download, ExternalLink, Image, Link, Trash2, Upload } from 'lucide-react'
import type { BackupPreview } from '../shared/api'
import { ActionError, Button, Confirm, DateValue, Empty, Heading, Sheet, readResult, useAction } from './ui'
import { type Message, printScreenStatusLabels, useText, winVStatusLabels } from './i18n'

export function useHealth(refreshOnFocus=false) {
  return useQuery({queryKey:['health'],queryFn:async () => readResult(await window.takwed.health()),
    refetchOnWindowFocus:refreshOnFocus ? 'always' : false})
}

function SettingsCard({title,children}: {title:Message;children:ReactNode}) {
  const t = useText()
  return <section className="panel form"><h2>{t(title)}</h2>{children}</section>
}

export function RecyclePage() {
  const t = useText()
  const {run,busy} = useAction()
  const [deletion,setDeletion] = useState<string>()
  const [empty,setEmpty] = useState(false)
  const items = useQuery({queryKey:['trash'],queryFn:async () => readResult(await window.takwed.trashList())})
  return <>
    <Heading title="recycle" description="recycleIntro">
      <Button icon={Trash2} disabled={busy || !items.data?.length} onClick={() => setEmpty(true)}>{t('BinClear')}</Button>
    </Heading>
    <div className="panel data-list">
      {items.isPending ? <p>{t('loading')}</p> : items.isError ? <p role="alert">{t('unavailable')}</p>
      : !items.data.length ? <Empty icon={Archive} title="emptyRecycle" />
      : items.data.map(row => <article key={row.id} className="data-row">
        <span className="record-icon"><Archive size={18} aria-hidden="true"/></span>
        <div className="data-copy"><strong dir="auto">{row.title || t(row.type === 'category' ? 'category' : 'content')}</strong><DateValue value={row.deletedAt}/></div>
        <div className="actions">
          <Button disabled={busy} onClick={() => void run(() => window.takwed.restoreTrash({id:row.id}),'restored')}>{t('restore')}</Button>
          <Button disabled={busy} icon={Trash2} aria-label={t('removeForever')} title={t('removeForever')} onClick={() => setDeletion(row.id)} />
        </div>
      </article>)}
    </div>
    {deletion && <Confirm title="removeForever" description="purgePrompt" danger close={() => setDeletion(undefined)}
      action={() => run(() => window.takwed.purgeTrash({id:deletion,confirmed:true}),'done')} />}
    {empty && <Confirm title="BinClear" description="BinClearBody" danger close={() => setEmpty(false)}
      action={() => run(() => window.takwed.emptyTrash(true),'done')} />}
  </>
}

export function BackupPage() {
  const t = useText()
  const {run,busy,error,notify} = useAction()
  const [form,setForm] = useState<'create' | 'inspect'>()
  const [preview,setPreview] = useState<BackupPreview>()
  const [pin,setPin] = useState('')
  const [replace,setReplace] = useState(false)
  const [cancelling,setCancelling] = useState(false)
  const cancelRequested = useRef(false)
  const vault = useQuery({queryKey:['vault'],queryFn:async () => readResult(await window.takwed.vaultState())})
  function entry(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const passphrase = String(data.get('passphrase') ?? '')
    const confirmation = String(data.get('repeat') ?? '')
    void (async () => {
      if (form === 'create') {
        const result = await run(() => window.takwed.backupCreate({passphrase,confirmation}))
        if (result.ok && result.data) {
          setForm(undefined)
          notify(result.data.historyRecorded ? 'desktop.eventBackup' : 'desktop.backupSavedWithoutHistory')
        }
      } else {
        const result = await run(() => window.takwed.backupInspect(passphrase))
        if (result.ok && result.data) {setForm(undefined);setPreview(result.data)}
      }
      if (cancelRequested.current) setForm(undefined)
      cancelRequested.current = false
      setCancelling(false)
    })()
  }
  function cancelEntry() {
    if (!busy) {
      setForm(undefined)
      return
    }
    if (cancelRequested.current) return
    cancelRequested.current = true
    setCancelling(true)
    const allowRetry = () => {
      cancelRequested.current = false
      setCancelling(false)
    }
    void window.takwed.backupCancel().then(result => {
      if (!result.ok || !result.data) allowRetry()
    },allowRetry)
  }
  async function restore(mode:'replace' | 'merge') {
    if (!preview) return
    const result = await run(() => window.takwed.backupRestore({id:preview.id,pin:pin || undefined,mode}),'restored')
    if (result.ok || result.messageKey === 'errors.BACKUP_INVALID' || result.messageKey === 'errors.RESTORE_FAILED') {
      setPreview(undefined)
      setReplace(false)
      setPin('')
    }
    return result
  }
  const needsPin=preview?.includesVault === true
  const localVaultLocked=needsPin && vault.data?.configured === true && !vault.data.expiresAt
  const invalidPin=needsPin && !/^(?:\d{4}|\d{6})$/.test(pin)
  const mergeBlocked=needsPin && (!vault.data || localVaultLocked || (!vault.data.configured && invalidPin))
  const count = new Intl.NumberFormat(document.documentElement.lang)
  return <>
    <Heading title="backups" description="backupIntro" />
    <div className="settings-grid">
      <SettingsCard title="backupCreate">
        <p className="muted">{t('backupIncludes')}</p>
        <Button icon={Download} className="primary" onClick={() => setForm('create')}>{t('backupCreate')}</Button>
      </SettingsCard>
      <SettingsCard title="backupRestore">
        <p className="muted">{t('passphraseHelp')}</p>
        <Button icon={Upload} onClick={() => setForm('inspect')}>{t('backupFile')}</Button>
      </SettingsCard>
    </div>
    {form && <Sheet title={form === 'create' ? 'backupCreate' : 'backupRestore'} description="passphraseHelp" busy={busy} close={() => setForm(undefined)}>
      <form className="form" onSubmit={entry}>
        <label>{t('passphrase')}<input name="passphrase" type="password" minLength={14} maxLength={512} required autoComplete="off"/></label>
        {form === 'create' && <label>{t('repeatPassphrase')}<input name="repeat" type="password" minLength={14} maxLength={512} required autoComplete="off"/></label>}
        <ActionError messageKey={error}/>
        <div className="dialog-actions"><Button disabled={cancelling} onClick={cancelEntry}>{t(cancelling ? 'working' : 'cancel')}</Button>
          <Button type="submit" className="primary" disabled={busy}>{t(busy ? 'backupWorking' : form === 'create' ? 'save' : 'backupFile')}</Button></div>
      </form>
    </Sheet>}
    {preview && !replace && <Sheet title="backupPreview" busy={busy} close={() => {
      if (!busy) {void window.takwed.backupCancel();setPin('');setPreview(undefined)}
    }}>
      <dl className="statistics">
        {(['history','library','credentials','images'] as const).map(key =>
          <div key={key}><dt>{t(key === 'images' ? 'image' : key)}</dt><dd>{count.format(preview[key])}</dd></div>)}
      </dl>
      {preview.includesExportFolder && <p className="muted">{t('backupExportFolderPreview')}</p>}
      {needsPin && <label className="form">{t('newRestorePin')}<input dir="ltr" value={pin} type="password" inputMode="numeric"
        maxLength={6} autoComplete="new-password" onPaste={event => event.preventDefault()} onChange={event => setPin(event.target.value)}/></label>}
      {localVaultLocked && <p className="muted">{t('backupUnlockBeforeMerge')}</p>}
      <ActionError messageKey={error}/>
      <div className="dialog-actions">
        <Button disabled={busy || mergeBlocked}
          onClick={() => void restore('merge')}>{t('merge')}</Button>
        <Button className="danger" disabled={busy || invalidPin}
          onClick={() => setReplace(true)}>{t('replace')}</Button>
      </div>
    </Sheet>}
    {replace && <Confirm title="replace" description="replacePrompt" danger close={() => setReplace(false)} action={() => restore('replace')} />}
  </>
}

export function UploadsPage() {
  const t = useText()
  const {run,busy} = useAction()
  const [confirmation,setConfirmation] = useState<{id:string;mode:'deleteRemote'|'forget'}>()
  const list = useQuery({queryKey:['uploads'],queryFn:async () => readResult(await window.takwed.uploads())})
  return <>
    <Heading title="uploads" description="uploadIntro">
      <Button onClick={() => void run(() => window.takwed.openLink('providerTerms'))}>{t('providerTerms')}</Button>
      <Button onClick={() => void run(() => window.takwed.openLink('providerPrivacy'))}>{t('providerPrivacy')}</Button>
    </Heading>
    <div className="panel data-list upload-list">
      {list.isPending ? <p>{t('loading')}</p> : list.isError ? <p role="alert">{t('unavailable')}</p>
      : !list.data.length ? <Empty icon={CloudUpload} title="emptyUploads" />
      : list.data.map(row => <article key={row.id} className="data-row upload-row">
        {row.thumbnail ? <img src={row.thumbnail} className="record-image" alt={t('image')}/>
          : <span className="record-icon"><CloudUpload size={18} aria-hidden="true"/></span>}
        <div className="data-copy"><strong dir="ltr" title={row.page}>{row.page}</strong><DateValue value={row.date}/>
          <small><bdi>BasePic</bdi> · {t(row.status === 'deleted' ? 'remoteDeleted' : 'uploadActive')}</small></div>
        <div className="actions">
          {row.status !== 'deleted' && <>
            <Button icon={Link} disabled={busy} onClick={() => void run(() => window.takwed.uploadAction({id:row.id,mode:'copyPage'}),'copied')}>{t('copyLink')}</Button>
            <Button icon={Image} disabled={busy} onClick={() => void run(() => window.takwed.uploadAction({id:row.id,mode:'copyImage'}),'copied')}>{t('directLink')}</Button>
            <Button icon={ExternalLink} disabled={busy} onClick={() => void run(() => window.takwed.uploadAction({id:row.id,mode:'open'}))}>{t('openLink')}</Button>
            <Button className="subtle-danger" disabled={busy} onClick={() => setConfirmation({id:row.id,mode:'deleteRemote'})}>{t('deleteRemote')}</Button>
          </>}
          <Button disabled={busy} icon={Trash2} title={t('forget')} aria-label={t('forget')}
            onClick={() => setConfirmation({id:row.id,mode:'forget'})}/>
        </div>
      </article>)}
    </div>
    {confirmation && <Confirm title={confirmation.mode} description={confirmation.mode === 'deleteRemote' ? 'remotePrompt' : 'forgetPrompt'}
      danger close={() => setConfirmation(undefined)} action={() => run(() => window.takwed.uploadAction(confirmation),'done')} />}
  </>
}

export function DiagnosticsPage() {
  const t = useText()
  const {run,busy} = useAction()
  const health = useHealth()
  const data = health.data
  return <>
    <Heading title="healthTitle" description="healthIntro">
      <Button icon={Download} disabled={busy || !data} onClick={() => void run(window.takwed.diagnostics)}>{t('exportDiagnostics')}</Button>
    </Heading>
    {!data ? <p role={health.isError ? 'alert' : 'status'}>{t(health.isError ? 'unavailable' : 'loading')}</p>
    : <dl className="panel health-list">
      <div><dt>{t('nativeListener')}</dt><dd>{t(data.listening ? 'registered' : 'unavailable')}</dd></div>
      <div><dt>{t('startupConsent')}</dt><dd>{t(({enabled:'startupEnabled',disabled:'startupDisabled',
        blocked:'startupBlocked',misconfigured:'startupMisconfigured',unavailable:'unavailable'} as const)[data.startupStatus])}</dd></div>
      <div><dt>{t('startupTray')}</dt><dd>{t(data.trayAvailable ? 'registered' : 'unavailable')}</dd></div>
      <div><dt>{t('winV')}</dt><dd>{t(winVStatusLabels[data.winVStatus])}</dd></div>
      <div><dt>{t('printScreenReplacement')}</dt><dd>{t(printScreenStatusLabels[data.printScreenStatus])}</dd></div>
      <div><dt>{t('pasteShortcut')}</dt><dd>{t(data.pasteShortcutRegistered ? 'registered' : 'unavailable')}</dd></div>
      <div><dt>{t('captureShortcut')}</dt><dd>{t(data.captureShortcutRegistered ? 'registered' : 'unavailable')}</dd></div>
      <div><dt>{t('lastEvent')}</dt><dd>{data.lastClipboardEvent ? <DateValue value={data.lastClipboardEvent}/> : t('never')}</dd></div>
      <div><dt>{t('database')}</dt><dd dir="ltr">{data.databaseVersion}</dd></div>
      <div><dt>{t('runtime')}</dt><dd dir="ltr">{data.runtime}</dd></div>
    </dl>}
  </>
}

export function NotificationsPage() {
  const t = useText()
  const {t:translate} = useTranslation()
  const {run} = useAction()
  const [clear,setClear] = useState(false)
  const items = useQuery({queryKey:['notifications'],queryFn:async () => readResult(await window.takwed.notifications())})
  return <>
    <Heading title="notifications" description="noticeIntro">
      <Button icon={Trash2} disabled={!items.data?.length} onClick={() => setClear(true)}>{t('clearNotices')}</Button>
    </Heading>
    <div className="panel data-list">
      {items.isPending ? <p>{t('loading')}</p> : items.isError ? <p role="alert">{t('unavailable')}</p>
      : !items.data.length ? <Empty icon={Bell} title="emptyNotices"/>
      : items.data.map(item => <article className="data-row" key={item.id}>
        <span className="record-icon"><Bell size={18} aria-hidden="true"/></span>
        <div className="data-copy"><strong>{translate(item.key)}</strong><DateValue value={item.timestamp}/></div>
      </article>)}
    </div>
    {clear && <Confirm title="clearNotices" description="clearNoticesBody" danger close={() => setClear(false)}
      action={() => run(() => window.takwed.clearNotifications(true),'done')} />}
  </>
}

export function StoragePage() {
  const t = useText()
  const {run} = useAction()
  const [clean,setClean] = useState(false)
  const status = useQuery({queryKey:['storage'],queryFn:async () => readResult(await window.takwed.storage())})
  const count = new Intl.NumberFormat(document.documentElement.lang)
  const megs = new Intl.NumberFormat(document.documentElement.lang,{style:'unit',unit:'megabyte',maximumFractionDigits:1})
  return <>
    <Heading title="storage" description="storageIntro">
      <Button icon={Trash2} disabled={!status.data} onClick={() => setClean(true)}>{t('cleanImages')}</Button>
    </Heading>
    {!status.data ? <p role={status.isError ? 'alert' : 'status'}>{t(status.isError ? 'unavailable' : 'loading')}</p>
    : <dl className="panel health-list">
      <div><dt>{t('storageHistory')}</dt><dd>{count.format(status.data.history)}</dd></div>
      <div><dt>{t('storageImages')}</dt><dd>{count.format(status.data.images)}</dd></div>
      <div><dt>{t('storageBytes')}</dt><dd>{megs.format(status.data.bytes/1_000_000)}</dd></div>
      <div><dt>{t('storageFree')}</dt><dd>{megs.format(status.data.free/1_000_000)}</dd></div>
    </dl>}
    {clean && <Confirm title="cleanImages" description="cleanImagesBody" danger close={() => setClean(false)}
      action={() => run(() => window.takwed.cleanImages(true),'done')} />}
  </>
}

export function HelpPage() {
  const t = useText()
  const topics: Array<[Message,Message]> = [
    ['winV','shortcutHelp'],['helpPaste','manualPaste'],['helpHistory','helpHistoryBody'],
    ['helpCapture','captureHint'],['helpBackup','backupIncludes'],
  ]
  return <>
    <Heading title="help" description="helpIntro"/>
    <div className="panel help-list">
      {topics.map(([title,body]) => <details key={title}><summary>{t(title)}</summary><p>{t(body)}</p></details>)}
    </div>
  </>
}

