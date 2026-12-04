import { useDeferredValue, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Copy, Eye, KeyRound, LockKeyhole, LockKeyholeOpen, Pencil, Plus, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react'
import type { CredentialSummary, VaultState } from '../shared/model'
import { type Message, useText } from './i18n'
import { RecordMenu } from './record-menu'
import { SearchField } from './toolbar'
import { ActionError, Button, Empty, Heading, Sheet, readResult, useAction } from './ui'
import { CredentialDialog, VaultPinDialog, VaultResetDialog } from './vault-forms'

type SecretIntent = {action:'copy'|'reveal';credential:CredentialSummary}
type VaultDialog =
  | {kind:'setup'|'change'|'new'|'reset'}
  | {kind:'unlock';intent?:SecretIntent}
  | {kind:'edit'|'delete';credential:CredentialSummary}
const pageSize=40

function Countdown({deadline}:{deadline:number}) {
  const t=useText()
  const [now,setNow]=useState(Date.now)
  useEffect(() => {
    const timer=window.setInterval(() => setNow(Date.now()),1000)
    return () => window.clearInterval(timer)
  },[])
  const seconds=Math.max(0,Math.ceil((deadline-now)/1000))
  const remaining=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`
  return <div className="vault-timing">
    <span>{t('vaultTimeRemaining')}</span>
    <bdi role="timer" dir="ltr">{remaining}</bdi>
    <progress max={1800} value={Math.min(1800,seconds)} aria-label={t('vaultTimeRemaining')}/>
  </div>
}

function VaultStatus({state,unlocked,busy,manage,lock}:{
  state:VaultState;unlocked:boolean;busy:boolean;manage:(dialog:VaultDialog)=>void;lock:()=>void
}) {
  const t=useText()
  const Icon=unlocked ? ShieldCheck : LockKeyhole
  return <section className={'vault-security panel'+(unlocked ? ' vault-security-open' : '')} aria-label={t('vaultSession')}>
    <div className="vault-status">
      <span className="vault-status-icon"><Icon size={24} aria-hidden="true"/></span>
      <div className="vault-status-copy">
        <h2>{t(unlocked ? 'unlocked' : state.configured ? 'locked' : 'vaultNotConfigured')}</h2>
        <p>{t(unlocked ? 'vaultSessionHelp' : state.configured ? 'vaultLockedHelp' : 'vaultSetupHelp')}</p>
      </div>
      {unlocked && state.expiresAt && <Countdown key={state.expiresAt} deadline={state.expiresAt}/>}
    </div>
    {state.configured && <div className="vault-security-actions toolbar-actions">
      {unlocked && <Button icon={LockKeyhole} disabled={busy} onClick={lock}>{t('lockVault')}</Button>}
      <Button icon={KeyRound} disabled={busy} onClick={() => manage({kind:'change'})}>{t('changePin')}</Button>
      <Button icon={ShieldAlert} className="subtle-danger vault-reset-action" disabled={busy}
        onClick={() => manage({kind:'reset'})}>{t('resetVault')}</Button>
    </div>}
  </section>
}

function CredentialCard({item,unlocked,busy,manage,copyUsername,secret}:{
  item:CredentialSummary;unlocked:boolean;busy:boolean;manage:(dialog:VaultDialog)=>void
  copyUsername:()=>void;secret:(action:SecretIntent['action'])=>void
}) {
  const t=useText()
  const titleId='vault-card-'+item.id
  const hasUsername=Boolean(item.username?.trim())
  return <article className="vault-record" aria-labelledby={titleId}>
    <div className="vault-record-heading">
      <span className="vault-record-icon"><KeyRound size={17} aria-hidden="true"/></span>
      <h3 id={titleId} title={item.title}><bdi>{item.title}</bdi></h3>
      {unlocked && <RecordMenu disabled={busy}>
        <Button role="menuitem" tabIndex={-1} icon={Pencil} onClick={() => manage({kind:'edit',credential:item})}>{t('edit')}</Button>
        <Button role="menuitem" tabIndex={-1} icon={Trash2} className="subtle-danger"
          onClick={() => manage({kind:'delete',credential:item})}>{t('delete')}</Button>
      </RecordMenu>}
    </div>
    <div className="vault-record-fields">
      <div className="vault-record-field" role="group" aria-label={t('username')}>
        <div><span>{t('username')}</span>
          <bdi title={hasUsername ? item.username ?? undefined : undefined}>{hasUsername ? item.username : t('missingUsername')}</bdi>
        </div>
        <Button icon={Copy} disabled={busy || !hasUsername} aria-label={t('copyUsername')}
          title={t(hasUsername ? 'copyUsername' : 'missingUsername')} onClick={copyUsername}/>
      </div>
      <div className="vault-record-field vault-record-secret" role="group" aria-label={t('password')}>
        <div><span>{t('password')}</span><bdi aria-hidden="true">••••••••</bdi></div>
        <Button icon={Copy} disabled={busy} aria-label={t('copyPassword')} title={t('copyPassword')} onClick={() => secret('copy')}/>
        <Button icon={Eye} disabled={busy} aria-label={t('revealPassword')} title={t('revealPassword')} onClick={() => secret('reveal')}/>
      </div>
    </div>
  </article>
}

function DeleteCredential({item,close}:{item:CredentialSummary;close:()=>void}) {
  const t=useText()
  const {run,busy,error}=useAction()
  return <Sheet title="delete" description="credentialDelete" icon={Trash2} className="vault-sheet" busy={busy} close={close}>
    <p className="vault-delete-subject"><bdi>{item.title}</bdi></p>
    <ActionError messageKey={error}/>
    <div className="dialog-actions">
      <Button disabled={busy} onClick={close} data-initial-focus>{t('cancel')}</Button>
      <Button className="danger" disabled={busy} onClick={() => {
        void run(() => window.takwed.deleteCredential({id:item.id,confirmed:true}),'done').then(result => {if (result.ok) close()})
      }}>{t(busy ? 'working' : 'confirm')}</Button>
    </div>
  </Sheet>
}

export function VaultPage() {
  const t=useText()
  const {run,busy}=useAction()
  const [dialog,setDialog]=useState<VaultDialog>()
  const [search,setSearch]=useState('')
  const [count,setCount]=useState(pageSize)
  const term=useDeferredValue(search.trim().toLocaleLowerCase())
  const status=useQuery({queryKey:['vault'],queryFn:async () => readResult(await window.takwed.vaultState())})
  const credentials=useQuery({queryKey:['credentials'],queryFn:async () => readResult(await window.takwed.credentials())})
  const state=status.data
  const unlocked=Boolean(state?.expiresAt && state.expiresAt>Date.now())
  const rows=credentials.data?.filter(item => !term || [item.title,item.username].some(
    value => value?.toLocaleLowerCase().includes(term),
  )) ?? []
  const close=()=>setDialog(undefined)
  const needsUnlock=dialog?.kind === 'new' || dialog?.kind === 'edit' || dialog?.kind === 'delete'

  useEffect(() => () => { void window.takwed.hideCredential() },[])
  const deadline=state?.expiresAt
  const refetch=status.refetch
  useEffect(() => {
    if (!deadline) return
    const timer=window.setTimeout(() => { void refetch() },Math.max(0,deadline-Date.now()))
    return () => window.clearTimeout(timer)
  },[deadline,refetch])
  useEffect(() => {
    if (!unlocked && needsUnlock) setDialog(undefined)
  },[unlocked,needsUnlock])

  async function perform(intent:SecretIntent) {
    const id=intent.credential.id
    const result=await run(() => intent.action === 'copy'
      ? window.takwed.copyCredential({id,field:'password'})
      : window.takwed.revealCredential({id}),intent.action === 'copy' ? 'copied' : undefined)
    if (!result.ok && result.messageKey==='errors.VAULT_LOCKED') setDialog({kind:'unlock',intent})
  }

  function activate(intent:SecretIntent) {
    if (unlocked) void perform(intent)
    else setDialog({kind:'unlock',intent})
  }
  const pinIntent=dialog?.kind === 'unlock' ? dialog.intent : undefined
  const actionLabel:Message=unlocked ? 'newCredential' : state?.configured ? 'unlock' : 'setupPin'
  return <div className="vault-page">
    <Heading title="vault" description="vaultIntro">
      {state && <Button icon={unlocked ? Plus : LockKeyholeOpen} className="primary" disabled={busy}
        onClick={() => setDialog({kind:unlocked ? 'new' : state.configured ? 'unlock' : 'setup'})}>{t(actionLabel)}</Button>}
    </Heading>
    {status.isError ? <div className="panel list-state"><p role="alert">{t('unavailable')}</p>
      <Button onClick={() => void status.refetch()}>{t('retry')}</Button></div>
      : !state ? <p role="status" className="list-state">{t('loading')}</p> : <>
        <VaultStatus state={state} unlocked={unlocked} busy={busy} manage={setDialog} lock={() => void run(window.takwed.vaultLock)}/>
        <section className="vault-collection" aria-labelledby="vault-collection-title">
          <div className="vault-collection-header">
            <h2 id="vault-collection-title">{t('vaultCredentials')}</h2>
            {!!credentials.data?.length && <SearchField className="vault-search" label={t('vaultSearch')} maxLength={160} value={search}
              onChange={value => {setSearch(value);setCount(pageSize)}}/>}
          </div>
          {credentials.isError ? <div className="panel list-state"><p role="alert">{t('unavailable')}</p>
            <Button onClick={() => void credentials.refetch()}>{t('retry')}</Button></div>
            : credentials.isPending ? <p role="status" className="list-state">{t('loading')}</p>
            : !rows.length ? <div className="panel"><Empty icon={KeyRound}
              title={search ? 'noResults' : 'emptyVault'} body={search ? 'noResultsBody' : unlocked ? 'vaultEmptyOpen' : 'emptyVaultBody'}/></div>
            : <>
              <div className="vault-records">
                {rows.slice(0,count).map(item => <CredentialCard key={item.id} item={item} unlocked={unlocked} busy={busy}
                  manage={setDialog} copyUsername={() => void run(() => window.takwed.copyCredential({id:item.id,field:'username'}),'copied')}
                  secret={action => activate({action,credential:item})}/>)}
              </div>
              {rows.length>count && <Button className="vault-more" onClick={() => setCount(value => value+pageSize)}>{t('vaultShowMore')}</Button>}
            </>}
        </section>
      </>}
    {(dialog?.kind === 'setup' || dialog?.kind === 'unlock' || dialog?.kind === 'change') &&
      <VaultPinDialog key={dialog.kind} mode={dialog.kind} close={close}
        intent={pinIntent && {label:pinIntent.action === 'copy' ? 'copyPassword' : 'revealPassword',title:pinIntent.credential.title}}
        complete={() => {close();if (pinIntent) void perform(pinIntent)}}/>}
    {unlocked && (dialog?.kind === 'new' || dialog?.kind === 'edit') &&
      <CredentialDialog key={dialog.kind === 'edit' ? dialog.credential.id : 'new'} credential={dialog.kind === 'edit' ? dialog.credential : undefined} close={close}/>}
    {unlocked && dialog?.kind === 'delete' && <DeleteCredential item={dialog.credential} close={close}/>}
    {dialog?.kind === 'reset' && <VaultResetDialog close={close}/>}
  </div>
}
