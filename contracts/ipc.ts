import type {
  AppLocale, BackupSummary, ClipboardHistoryItem, LibraryCategory, LibraryItem,
  SearchQuery, PageResult, ThemeMode, UploadRecord, UUID
} from './domain';
import type { Result } from './errors';

export type PasteMode = 'normal' | 'plain-text';
export type DeletePolicy = 'move-contents' | 'recycle-subtree';
export type RestoreMode = 'replace' | 'merge';

export interface SettingsSnapshot {
  locale: AppLocale;
  theme: ThemeMode;
  direction: 'ltr' | 'rtl';
  historyRetentionDays: number;
  recycleBinRetentionDays: number;
  quickSaveEnabled: boolean;
}

export interface TakwedApi {
  app: {
    getVersion(): Promise<Result<string>>;
    getHealthStatus(): Promise<Result<Record<string, string | number | boolean>>>;
    quit(): Promise<Result<void>>;
  };
  window: {
    minimize(): Promise<Result<void>>;
    toggleMaximize(): Promise<Result<void>>;
    closeMainWindow(): Promise<Result<void>>;
  };
  clipboard: {
    getCaptureStatus(): Promise<Result<{ state: 'listening' | 'paused' | 'degraded' | 'unavailable'; reason?: string }>>;
    pauseCapture(): Promise<Result<void>>;
    resumeCapture(): Promise<Result<void>>;
    getHistory(query: SearchQuery): Promise<Result<PageResult<ClipboardHistoryItem>>>;
    getHistoryItem(id: UUID): Promise<Result<ClipboardHistoryItem>>;
    pasteHistoryItem(id: UUID, mode: PasteMode): Promise<Result<{ pasted: boolean; clipboardReady: boolean }>>;
    deleteHistoryItems(ids: UUID[]): Promise<Result<void>>;
    clearHistory(): Promise<Result<void>>;
  };
  library: {
    listCategories(parentId?: UUID | null): Promise<Result<LibraryCategory[]>>;
    createCategory(input: { parentId?: UUID | null; name: string; description?: string; iconKey?: string; colorToken?: string }): Promise<Result<LibraryCategory>>;
    updateCategory(id: UUID, patch: Partial<Pick<LibraryCategory, 'name' | 'description' | 'iconKey' | 'colorToken' | 'sortOrder'>>): Promise<Result<LibraryCategory>>;
    moveCategory(id: UUID, parentId: UUID | null, sortOrder: number): Promise<Result<void>>;
    duplicateCategory(id: UUID, parentId: UUID | null): Promise<Result<LibraryCategory>>;
    deleteCategory(id: UUID, policy: DeletePolicy): Promise<Result<void>>;
    listItems(query: SearchQuery): Promise<Result<PageResult<LibraryItem>>>;
    createItem(input: Record<string, unknown>): Promise<Result<LibraryItem>>;
    updateItem(id: UUID, patch: Record<string, unknown>): Promise<Result<LibraryItem>>;
    duplicateItem(id: UUID, categoryId: UUID | null): Promise<Result<LibraryItem>>;
    moveItems(ids: UUID[], categoryId: UUID | null): Promise<Result<void>>;
    deleteItems(ids: UUID[]): Promise<Result<void>>;
    setFavorite(id: UUID, value: boolean): Promise<Result<void>>;
    setPinned(id: UUID, value: boolean): Promise<Result<void>>;
  };
  vault: {
    getStatus(): Promise<Result<{ configured: boolean; unlocked: boolean; expiresAt?: string }>>;
    setupPin(pin: string, confirmPin: string): Promise<Result<void>>;
    unlock(pin: string): Promise<Result<{ expiresAt: string }>>;
    lockNow(): Promise<Result<void>>;
    copyPassword(itemId: UUID): Promise<Result<void>>;
    resetVault(confirmPhrase: string): Promise<Result<void>>;
  };
  backup: {
    create(options: { includePasswords: true; destinationDirectory: string; passphrase: string }): Promise<Result<BackupSummary>>;
    validate(fileToken: string, passphrase: string): Promise<Result<BackupSummary>>;
    restore(fileToken: string, passphrase: string, mode: RestoreMode): Promise<Result<void>>;
    list(): Promise<Result<BackupSummary[]>>;
  };
  capture: {
    start(): Promise<Result<{ sessionId: string }>>;
    cancel(): Promise<Result<void>>;
  };
  editor: {
    copyFlattened(sessionId: string): Promise<Result<void>>;
    saveAs(sessionId: string, format: 'png' | 'jpeg' | 'webp'): Promise<Result<{ filePath: string }>>;
    print(sessionId: string): Promise<Result<void>>;
    upload(sessionId: string): Promise<Result<UploadRecord>>;
  };
  uploads: {
    list(): Promise<Result<UploadRecord[]>>;
    deleteRemote(id: UUID): Promise<Result<void>>;
  };
  settings: {
    get(): Promise<Result<SettingsSnapshot>>;
    setLocale(locale: AppLocale): Promise<Result<void>>;
    setTheme(theme: ThemeMode): Promise<Result<void>>;
  };
  shortcuts: {
    getWinVStatus(): Promise<Result<{ enabled: boolean; installed: boolean; fallback: string; reason?: string }>>;
  };
  events: {
    onHistoryChanged(callback: () => void): () => void;
    onUploadProgress(callback: (value: { operationId: string; sentBytes?: number; totalBytes?: number; state: string }) => void): () => void;
    onBackupProgress(callback: (value: { operationId: string; stage: string; percent?: number }) => void): () => void;
    onNativeStatusChanged(callback: (value: { clipboard: string; winV: string }) => void): () => void;
  };
}

