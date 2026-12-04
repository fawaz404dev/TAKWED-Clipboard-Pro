import { z } from 'zod'
import type { AppErrorCode, Result } from '../../contracts/errors'
import { categoryColor, categoryIcon, identifier, kind, preferences, recordEditLimit, scope } from './model'
import type { CaptureSelection, CaptureSession, Category, CredentialSummary, DesktopNotice, Health, Preferences, RecordSummary, TrashedRecord, VaultState } from './model'

const none = z.undefined()
const ids = z.array(identifier).min(1).max(200)
const id = z.object({ id: identifier }).strict()
const title = z.string().trim().min(1).max(160)
const pin = z.string().regex(/^(?:[0-9]{4}|[0-9]{6})$/)
export const vaultResetPhrases = {'en-US':'RESET VAULT','ar-EG':'إعادة ضبط الخزنة'} as const
const generation = z.int().positive()
const field = z.string().max(recordEditLimit)
const categoryProperties = { description:z.string().trim().max(280).optional(), color:categoryColor.optional(), icon:categoryIcon.optional() }
const passphrase = z.string().min(14).max(512)
const links = z.enum(['website','github','releases','support','companyTeam','companyWhatsApp','providerTerms','providerPrivacy'])
const exportBytes = z.instanceof(Uint8Array).refine(value => value.byteLength >= 24 && value.byteLength <= 200_000_000)
const categoryShortcut = z.templateLiteral(['category:',identifier])
const extraShortcutTarget = z.union([z.enum(['openWindow','toggleCapture','lockVault']),categoryShortcut])
export type ShortcutTarget = z.infer<typeof extraShortcutTarget>
export const shortcutRecordingMs = 20_000
const retention = preferences.pick({historyDays:true,recycleDays:true})
const captureDrag = z.object({
  start:z.object({x:z.number().min(0).max(1),y:z.number().min(0).max(1)}).strict(),
  end:z.object({x:z.number().min(-100_000).max(100_000),y:z.number().min(-100_000).max(100_000)}).strict(),
}).strict().nullable()
const captureRegion = z.object({id:identifier,drag:captureDrag}).strict()
export const routes = {
  'settings:get': none,
  'settings:defaults': none,
  'settings:update': preferences.partial(),
  'settings:retentionImpact': retention,
  'settings:cleanExpired': z.literal(true),
  'settings:exportFolder': none,
  'settings:chooseExportFolder': none,
  'settings:resetExportFolder': none,
  'app:health': none,
  'app:diagnostics': none,
  'app:notifications': none,
  'app:clearNotifications': z.literal(true),
  'app:storage': none,
  'app:cleanImages': z.literal(true),
  'app:link': links,
  'app:show': z.enum(['main','popup']),
  'app:takeSettingsRequest': none,
  'app:popupTarget': none,
  'popup:unlock': z.object({generation,pin}).strict(),
  'popup:credentials': none,
  'popup:credential': z.object({
    generation,id:identifier,mode:z.enum(['copy','paste']),field:z.enum(['username','password']).optional(),
  }).strict(),
  'popup:delete': z.object({generation,scope,id:identifier,confirmed:z.literal(true)}).strict(),
  'popup:interaction': z.object({generation,active:z.boolean()}).strict(),
  'app:updateCheck': none,
  'window:action': z.enum(['minimize','maximize','close']),
  'window:maximized': none,
  'records:list': z.object({
    scope, search: z.string().max(280), type: kind.optional(), category: identifier.nullable().optional(),
    favorite: z.boolean().optional(), pinned: z.boolean().optional(), oldest: z.boolean().optional(), offset: z.int().min(0).max(1_000_000),
  }).strict(),
  'records:action': z.object({
    scope, id: identifier, mode: z.enum(['copy','paste','plain']),
    edit: field.optional(), generation: generation.optional(),
  }).strict(),
  'records:detail': z.object({ scope, id: identifier }).strict(),
  'records:openLink': z.object({ scope, id: identifier }).strict(),
  'records:removeHistory': z.object({ ids: ids.nullable(), confirmed: z.literal(true) }).strict(),
  'records:save': z.object({ id: identifier, category: identifier.nullable(), title:title.optional(), generation:generation.optional() }).strict(),
  'library:categories': none,
  'library:createCategory': z.object({ name: title, parent: identifier.nullable(), ...categoryProperties }).strict(),
  'library:updateCategory': z.object({ id: identifier, name: title, parent: identifier.nullable(), ...categoryProperties }).strict(),
  'library:reorderCategory': z.object({ id:identifier,direction:z.enum(['previous','next']) }).strict(),
  'library:duplicateCategory': z.object({ id: identifier, parent: identifier.nullable() }).strict(),
  'library:create': z.object({ title, value: field.min(1), category: identifier.nullable(),
    type: kind.exclude(['image']) }).strict(),
  'library:edit': z.object({ id: identifier, title, value: field.optional() }).strict(),
  'library:move': z.object({ ids, category: identifier.nullable(), generation:generation.optional() }).strict(),
  'library:duplicate': z.object({ id: identifier, category: identifier.nullable(), generation:generation.optional() }).strict(),
  'library:flag': z.object({ id: identifier, flag: z.enum(['favorite','pinned']), value: z.boolean(), generation:generation.optional() }).strict(),
  'library:bulk': z.object({ids,operation:z.enum(['favorite','unfavorite','duplicate']),category:identifier.nullable().optional()}).strict(),
  'library:trash': z.object({ type: z.enum(['library_item','category']), ids, confirmed: z.literal(true) }).strict(),
  'trash:list': none,
  'trash:restore': id,
  'trash:purge': z.object({ id: identifier, confirmed: z.literal(true) }).strict(),
  'trash:empty': z.literal(true),
  'vault:state': none,
  'vault:setup': z.object({ pin, confirmation: pin }).strict(),
  'vault:unlock': pin,
  'vault:changePin': z.object({current:pin,next:pin,confirmation:pin}).strict(),
  'vault:lock': none,
  'vault:list': none,
  'vault:create': z.object({ title, username: field.max(500), password: z.string().min(1).max(8192) }).strict(),
  'vault:edit': z.object({id:identifier,title,username:field.max(500),password:z.string().min(1).max(8192).optional()}).strict(),
  'vault:reveal': id,
  'vault:hideReveal': none,
  'vault:copy': z.object({ id: identifier, field: z.enum(['username','password']) }).strict(),
  'vault:delete': z.object({ id: identifier, confirmed: z.literal(true) }).strict(),
  'vault:reset': z.object({ confirmed:z.literal(true),phrase:z.enum(vaultResetPhrases) }).strict(),
  'backup:create': z.object({ passphrase, confirmation: passphrase }).strict(),
  'backup:inspect': passphrase,
  'backup:restore': z.object({ id: identifier, pin: pin.optional(), mode: z.enum(['replace','merge']) }).strict(),
  'backup:cancel': none,
  'capture:start': none,
  'capture:session': none,
  'capture:cancel': none,
  'capture:region': captureRegion,
  'capture:preview': captureRegion,
  'editor:export': z.object({ id: identifier, bytes: exportBytes,
    action: z.enum(['copy','save','quick','print','upload']), format: z.enum(['png','jpeg','webp']) }).strict(),
  'editor:cancelPrint': identifier,
  'uploads:list': none,
  'editor:uploadLink': z.object({id:identifier,mode:z.enum(['copy','open'])}).strict(),
  'editor:newCapture': identifier,
  'uploads:action': z.object({ id: identifier, mode: z.enum(['copyPage','copyImage','open','deleteRemote','forget']) }).strict(),
  'uploads:cancel': none,
  'uploads:connectivity': none,
  'shortcuts:list': none,
  'shortcuts:repairReplacements': none,
  'shortcuts:set': z.object({
    target:extraShortcutTarget,
    accelerator:z.string().min(3).max(70),
  }).strict(),
  'shortcuts:remove': id,
  'shortcuts:recording': z.object({id:identifier,active:z.boolean()}).strict(),
} as const

export interface BackupPreview {
  id: string
  history: number
  library: number
  credentials: number
  includesVault: boolean
  includesExportFolder: boolean
  images: number
}
export type BackupCreation = { historyRecorded:boolean } | null
export interface UploadSummary {
  provider: 'basepic'
  id: string
  page: string
  image: string
  date: string
  bytes: number
  status: 'active' | 'deleted'
  thumbnail: string | null
}
export interface UploadResult {
  uploadId:string
  page:string
  copied:boolean
}
export interface ExtraShortcut {
  id: string
  target: string
  category: string | null
  accelerator: string
  registered: boolean
  issue?: AppErrorCode
}
interface Outputs {
  'settings:get': Preferences
  'settings:defaults': Preferences
  'settings:update': Preferences
  'settings:retentionImpact': {history:number;recycle:number}
  'settings:exportFolder': string | null
  'settings:chooseExportFolder': boolean
  'app:health': Health
  'app:diagnostics': boolean
  'app:takeSettingsRequest': boolean
  'app:notifications': DesktopNotice[]
  'app:storage': {history:number;images:number;bytes:number;free:number}
  'app:cleanImages': number
  'app:updateCheck': { version: string | null; newer: boolean }
  'app:popupTarget': {category:string|null;generation:number;listening:boolean}
  'popup:unlock': VaultState
  'popup:credentials': (Pick<CredentialSummary,'id'|'title'> & {hasUsername:boolean})[]
  'popup:credential': 'copied' | 'pasted' | 'manual'
  'window:maximized': boolean
  'records:list': {items:RecordSummary[];hasMore:boolean}
  'records:action': 'copied' | 'pasted' | 'manual'
  'records:detail': { title: string | null; text: string | null; type: RecordSummary['type']; truncated:boolean }
  'records:save': string
  'library:categories': Category[]
  'library:createCategory': string
  'library:duplicateCategory': string
  'library:create': string
  'library:duplicate': string
  'trash:list': TrashedRecord[]
  'vault:state': VaultState
  'vault:setup': VaultState
  'vault:unlock': VaultState
  'vault:list': CredentialSummary[]
  'backup:create': BackupCreation
  'backup:inspect': BackupPreview | null
  'backup:cancel': boolean
  'capture:session': CaptureSession | null
  'editor:export': 'done' | 'cancelled' | UploadResult
  'uploads:list': UploadSummary[]
  'shortcuts:list': ExtraShortcut[]
  'shortcuts:repairReplacements': void
}

export type Route = keyof typeof routes
export type RouteInput<R extends Route> = z.infer<(typeof routes)[R]>
export type RouteOutput<R extends Route> = R extends keyof Outputs ? Outputs[R] : void
type Method<R extends Route> = RouteInput<R> extends undefined
  ? () => Promise<Result<RouteOutput<R>>>
  : (input: RouteInput<R>) => Promise<Result<RouteOutput<R>>>

export const actions = {
  getSettings: 'settings:get', updateSettings: 'settings:update',
  defaultSettings:'settings:defaults', retentionImpact:'settings:retentionImpact', cleanExpired:'settings:cleanExpired',
  exportFolder:'settings:exportFolder',chooseExportFolder:'settings:chooseExportFolder',resetExportFolder:'settings:resetExportFolder',
  health: 'app:health', diagnostics: 'app:diagnostics', openLink: 'app:link', show: 'app:show', updateCheck: 'app:updateCheck',
  takeSettingsRequest:'app:takeSettingsRequest',
  notifications: 'app:notifications',
  clearNotifications:'app:clearNotifications',storage:'app:storage',cleanImages:'app:cleanImages',
  popupTarget: 'app:popupTarget',
  popupUnlock: 'popup:unlock', popupCredentials: 'popup:credentials', usePopupCredential: 'popup:credential', popupDelete: 'popup:delete',
  popupInteraction: 'popup:interaction',
  windowAction: 'window:action', maximized: 'window:maximized',
  list: 'records:list', useRecord: 'records:action', detail: 'records:detail', openRecordLink:'records:openLink', removeHistory: 'records:removeHistory',
  saveRecord: 'records:save', categories: 'library:categories', createCategory: 'library:createCategory',
  updateCategory: 'library:updateCategory', duplicateCategory: 'library:duplicateCategory', createItem: 'library:create',
  reorderCategory:'library:reorderCategory',bulkLibrary:'library:bulk',
  editItem: 'library:edit', moveItems: 'library:move', duplicateItem: 'library:duplicate',
  flagItem: 'library:flag', trash: 'library:trash', trashList: 'trash:list', restoreTrash: 'trash:restore', purgeTrash: 'trash:purge',
  emptyTrash:'trash:empty',
  vaultState: 'vault:state', vaultSetup: 'vault:setup', vaultUnlock: 'vault:unlock', vaultLock: 'vault:lock',
  changePin:'vault:changePin', editCredential:'vault:edit', revealCredential:'vault:reveal', hideCredential:'vault:hideReveal',
  credentials: 'vault:list', createCredential: 'vault:create', copyCredential: 'vault:copy',
  deleteCredential: 'vault:delete', resetVault: 'vault:reset',
  backupCreate: 'backup:create', backupInspect: 'backup:inspect', backupRestore: 'backup:restore', backupCancel: 'backup:cancel',
  startCapture: 'capture:start', captureSession: 'capture:session', cancelCapture: 'capture:cancel',
  confirmRegion: 'capture:region', previewRegion:'capture:preview', exportImage: 'editor:export', uploads: 'uploads:list',
  cancelEditorPrint: 'editor:cancelPrint',
  editorUploadLink:'editor:uploadLink', newEditorCapture:'editor:newCapture',
  uploadAction: 'uploads:action', uploadCancel: 'uploads:cancel',
  uploadConnectivity:'uploads:connectivity',
  shortcuts: 'shortcuts:list', repairShortcutReplacements:'shortcuts:repairReplacements',
  setShortcut: 'shortcuts:set', removeShortcut: 'shortcuts:remove', shortcutRecording:'shortcuts:recording',
} as const satisfies Record<string, Route>

export type DesktopApi = {
  [K in keyof typeof actions]: Method<(typeof actions)[K]>
} & {
  onChanged(callback: () => void): () => void
  onHistoryChanged(callback: () => void): () => void
  onSettingsChanged(callback: () => void): () => void
  onShown(callback: () => void): () => void
  onPopupDismissed(callback: () => void): () => void
  onMaximized(callback: (maximized: boolean) => void): () => void
  onEditorClose(callback: () => void): () => void
  onCaptureSelection(callback: (selection:CaptureSelection | null) => void): () => void
  onNotice(callback: (code: AppErrorCode | 'PASTE_MANUAL') => void): () => void
  onShortcutChord(callback: (value: {id:string;accelerator:string}) => void): () => void
}

declare global {
  interface Window { takwed: DesktopApi }
}
