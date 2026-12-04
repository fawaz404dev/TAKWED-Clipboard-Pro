import { z } from 'zod'
import type { AppErrorCode } from '../../contracts/errors'

export const locale = z.enum(['en-US', 'ar-EG'])
export const theme = z.enum(['system', 'light', 'dark'])
export const kind = z.enum(['text', 'link', 'code', 'image', 'username'])
export const categoryColors = ['brand.primary','brand.violet','brand.emerald','brand.orange'] as const
export const categoryIcons = ['folder','archive','star','image'] as const
export const categoryColor = z.enum(categoryColors)
export const categoryIcon = z.enum(categoryIcons)
export const identifier = z.uuid()
export const bounds = z.object({
  x: z.int().min(-65536).max(65536),
  y: z.int().min(-65536).max(65536),
  width: z.int().min(1).max(16384),
  height: z.int().min(1).max(16384),
}).strict()
const hexColor = z.string().regex(/^#[\da-f]{6}$/i)
const stroke = z.object({
  color:hexColor,width:z.number().min(1).max(100),opacity:z.number().min(0.05).max(1),
}).strict()
export const editorDefaults = z.object({
  pen:stroke, arrow:stroke, line:stroke, rectangle:stroke, ellipse:stroke, highlighter:stroke,
  text:z.object({
    color:hexColor,size:z.int().min(8).max(160),weight:z.enum(['400','600','700']),
    stroke:hexColor,strokeWidth:z.number().min(0).max(12),
  }).strict(),
}).strict()
export type EditorDefaults = z.infer<typeof editorDefaults>
export const captureDefaults = z.object({
  dim:z.number().min(0.15).max(0.85),border:hexColor,threshold:z.int().min(2).max(18),
}).strict()
export type CaptureDefaults = z.infer<typeof captureDefaults>
export const imageFormat = z.enum(['png','jpeg','webp'])
export const preferences = z.object({
  locale,
  theme,
  paused: z.boolean(),
  reducedMotion: z.boolean(),
  compact: z.boolean(),
  startup: z.boolean(),
  onboarded: z.boolean(),
  closeBehavior: z.literal('tray'),
  historyDays: z.int().min(1).max(3650),
  recycleDays: z.int().min(1).max(3650),
  maskPreviews: z.boolean(),
  excludedApps: z.array(z.string().trim().regex(/^[^\\/:*?"<>|\r\n]{1,100}\.exe$/i)).max(50),
  pasteShortcut: z.string().min(3).max(70),
  replaceWinV: z.boolean(),
  replacePrintScreen: z.boolean(),
  captureShortcut: z.string().min(3).max(70),
  quickSave: z.boolean(),
  exportFormat: imageFormat,
  exportQuality: z.int().min(10).max(100),
  exportPrefix: z.string().trim().regex(/^[\p{L}\p{N}_ -]{1,35}$/u),
  editorDefaults,
  captureDefaults,
  systemNotifications:z.boolean(),
  toastDuration:z.int().min(2).max(15),
  uploadEnabled: z.boolean(),
}).strict()
export type Preferences = z.infer<typeof preferences>
export type PreferencePatch = Partial<Preferences>
export const scope = z.enum(['history', 'library'])
export const view = z.enum(['main', 'popup', 'overlay', 'editor'])
export type View = z.infer<typeof view>

export const recordPageSize = 60
export const recordEditLimit = 65_536

export interface RecordSummary {
  id: string
  type: z.infer<typeof kind>
  title: string | null
  preview: string
  image: string | null
  timestamp: string
  source?: string
  favorite: boolean
  pinned: boolean
}
export interface Category {
  id: string
  parentId: string | null
  name: string
  description: string | null
  color: z.infer<typeof categoryColor>
  icon: z.infer<typeof categoryIcon>
}
export interface TrashedRecord {
  id: string
  type: 'library_item' | 'category'
  title: string
  deletedAt: string
  expiresAt: string
}
export type ShortcutReplacementStatus = 'windows' | 'registered' | 'unavailable' | 'paused'
export type StartupStatus = 'enabled' | 'disabled' | 'blocked' | 'misconfigured' | 'unavailable'

export interface Health {
  startupSupported: boolean
  startupRegistered?: boolean
  startupStatus: StartupStatus
  trayAvailable: boolean
  shortcutsSupported: boolean
  pasteShortcutIssue?: AppErrorCode
  captureShortcutIssue?: AppErrorCode
  listening: boolean
  winVStatus: ShortcutReplacementStatus
  printScreenStatus: ShortcutReplacementStatus
  pasteShortcutRegistered: boolean
  captureShortcutRegistered: boolean
  lastClipboardEvent: number | null
  databaseVersion: string
  version: string
  runtime: string
}
export interface CaptureSession {
  id: string
  url: string
  width: number
  height: number
}
export interface CaptureBox {
  x:number
  y:number
  width:number
  height:number
}
export interface CaptureSelection {
  box:CaptureBox
  width:number
  height:number
  origin:boolean
}
export interface VaultState {
  configured: boolean
  expiresAt: number | null
}
export interface CredentialSummary {
  id: string
  title: string
  username: string | null
}
export interface DesktopNotice {
  id: string
  key: string
  timestamp: string
}
