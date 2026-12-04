/** Domain contracts for TAKWED Clipboard Pro. Keep secrets out of renderer-facing types. */
export type UUID = string;
export type ISODateTime = string;
export type ItemType = 'text' | 'link' | 'code' | 'image' | 'username' | 'credential';
export type HistoryItemType = Exclude<ItemType, 'credential'> | 'unsupported';

export interface ClipboardPayload {
  type: HistoryItemType;
  text?: string;
  html?: string;
  rtf?: string;
  url?: string;
  imageBlobHash?: string;
  mimeType?: string;
  byteLength: number;
  fingerprint: string;
  isSensitive: boolean;
  sourceAppName?: string;
  sourceExecutable?: string;
}

export interface ClipboardHistoryItem {
  id: UUID;
  type: HistoryItemType;
  title?: string;
  safePreview: string;
  textPreview?: string;
  url?: string;
  thumbnailUrl?: string;
  sourceAppName?: string;
  firstCopiedAt: ISODateTime;
  lastCopiedAt: ISODateTime;
  expiresAt: ISODateTime;
  isSensitive: boolean;
}

export interface LibraryCategory {
  id: UUID;
  parentId: UUID | null;
  name: string;
  description?: string;
  iconKey: string;
  colorToken: string;
  sortOrder: number;
  childCount: number;
  itemCount: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface LibraryItemBase {
  id: UUID;
  categoryId: UUID | null;
  type: ItemType;
  title: string;
  description?: string;
  isFavorite: boolean;
  isPinned: boolean;
  sortOrder: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface TextLibraryItem extends LibraryItemBase {
  type: 'text' | 'code';
  content: string;
  language?: string;
}
export interface LinkLibraryItem extends LibraryItemBase {
  type: 'link';
  url: string;
}
export interface ImageLibraryItem extends LibraryItemBase {
  type: 'image';
  blobHash: string;
  mimeType: string;
  width?: number;
  height?: number;
}
export interface UsernameLibraryItem extends LibraryItemBase {
  type: 'username';
  username: string;
  url?: string;
}
export interface CredentialLibraryItem extends LibraryItemBase {
  type: 'credential';
  username?: string;
  url?: string;
  passwordAvailable: true;
  passwordRevealed: false;
}
export type LibraryItem = TextLibraryItem | LinkLibraryItem | ImageLibraryItem | UsernameLibraryItem | CredentialLibraryItem;

export interface SearchQuery {
  scope: 'history' | 'library' | 'all';
  text: string;
  types?: ItemType[];
  categoryId?: UUID;
  from?: ISODateTime;
  to?: ISODateTime;
  sourceApp?: string;
  favoritesOnly?: boolean;
  limit: number;
  cursor?: string;
}

export interface PageResult<T> {
  items: T[];
  nextCursor?: string;
  totalEstimate?: number;
}

export interface BackupSummary {
  id: UUID;
  fileName: string;
  createdAt: ISODateTime;
  sizeBytes: number;
  formatVersion: number;
  includesPasswords: boolean;
  validation: 'not-validated' | 'valid' | 'invalid';
}

export interface UploadRecord {
  id: UUID;
  provider: 'basepic';
  pageUrl: string;
  imageUrl: string;
  originalFilename?: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: ISODateTime;
  remoteDeletedAt?: ISODateTime;
  status: 'active' | 'delete-failed' | 'deleted' | 'unknown';
  thumbnailUrl?: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type AppLocale = 'en-US' | 'ar-EG';
export type LayoutDirection = 'ltr' | 'rtl';
