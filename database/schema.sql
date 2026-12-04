-- TAKWED Clipboard Pro initial SQLite schema (design baseline).
-- All schema changes after v1 must be delivered as migrations.
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blobs (
  hash TEXT PRIMARY KEY,
  relative_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  width INTEGER,
  height INTEGER,
  ref_count INTEGER NOT NULL DEFAULT 0 CHECK (ref_count >= 0),
  created_at TEXT NOT NULL,
  last_accessed_at TEXT
);

CREATE TABLE IF NOT EXISTS clipboard_history (
  id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('text','link','code','image','username','unsupported')),
  title TEXT,
  safe_preview TEXT NOT NULL DEFAULT '',
  search_preview TEXT NOT NULL DEFAULT '',
  search_text TEXT,
  search_url TEXT,
  content_text TEXT,
  content_html TEXT,
  content_rtf TEXT,
  url TEXT,
  blob_hash TEXT REFERENCES blobs(hash) ON DELETE RESTRICT,
  source_app_name TEXT,
  source_executable TEXT,
  source_window_title TEXT,
  fingerprint TEXT NOT NULL,
  is_sensitive INTEGER NOT NULL DEFAULT 0 CHECK (is_sensitive IN (0,1)),
  first_copied_at TEXT NOT NULL,
  last_copied_at TEXT NOT NULL,
  consecutive_copy_count INTEGER NOT NULL DEFAULT 1 CHECK (consecutive_copy_count >= 1),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_last_copied ON clipboard_history(last_copied_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_expires ON clipboard_history(expires_at);
CREATE INDEX IF NOT EXISTS idx_history_fingerprint ON clipboard_history(fingerprint);
CREATE INDEX IF NOT EXISTS idx_history_type ON clipboard_history(item_type);

CREATE TABLE IF NOT EXISTS library_categories (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES library_categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT,
  icon_key TEXT NOT NULL DEFAULT 'folder',
  color_token TEXT NOT NULL DEFAULT 'brand.primary',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_categories_parent_sort ON library_categories(parent_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_categories_deleted ON library_categories(deleted_at);

CREATE TABLE IF NOT EXISTS library_items (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES library_categories(id) ON DELETE RESTRICT,
  item_type TEXT NOT NULL CHECK (item_type IN ('text','link','code','image','username','credential')),
  title TEXT NOT NULL,
  description TEXT,
  content_text TEXT,
  content_html TEXT,
  content_rtf TEXT,
  url TEXT,
  code_language TEXT,
  username TEXT,
  password_ciphertext BLOB,
  password_nonce BLOB,
  password_key_version INTEGER,
  blob_hash TEXT REFERENCES blobs(hash) ON DELETE RESTRICT,
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0,1)),
  is_pinned INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  CHECK (
    (item_type = 'credential' AND password_ciphertext IS NOT NULL AND password_nonce IS NOT NULL AND password_key_version IS NOT NULL)
    OR item_type <> 'credential'
  )
);
CREATE INDEX IF NOT EXISTS idx_library_category_sort ON library_items(category_id, is_pinned DESC, sort_order);
CREATE INDEX IF NOT EXISTS idx_library_type ON library_items(item_type);
CREATE INDEX IF NOT EXISTS idx_library_favorite ON library_items(is_favorite);
CREATE INDEX IF NOT EXISTS idx_library_deleted ON library_items(deleted_at);

CREATE TABLE IF NOT EXISTS recycle_bin (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('library_item','category')),
  entity_id TEXT NOT NULL,
  original_parent_id TEXT,
  snapshot_json TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  restored_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_recycle_expires ON recycle_bin(expires_at);
CREATE INDEX IF NOT EXISTS idx_recycle_entity ON recycle_bin(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS password_vault_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  key_version INTEGER NOT NULL,
  local_wrapped_vault_key BLOB NOT NULL,
  pin_verifier BLOB NOT NULL,
  pin_kdf_salt BLOB NOT NULL,
  pin_kdf_params_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS upload_history (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  remote_id TEXT NOT NULL,
  page_url TEXT NOT NULL,
  image_url TEXT NOT NULL,
  delete_key_wrapped BLOB,
  thumbnail_blob_hash TEXT REFERENCES blobs(hash) ON DELETE RESTRICT,
  original_filename TEXT,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  uploaded_at TEXT NOT NULL,
  remote_deleted_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('active','delete_failed','deleted','unknown')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_upload_uploaded ON upload_history(uploaded_at DESC);

CREATE TABLE IF NOT EXISTS backup_history (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  format_version INTEGER NOT NULL,
  schema_version TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  checksum_sha256 TEXT NOT NULL,
  includes_passwords INTEGER NOT NULL CHECK (includes_passwords IN (0,1)),
  validation_status TEXT NOT NULL CHECK (validation_status IN ('not_validated','valid','invalid')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shortcut_bindings (
  id TEXT PRIMARY KEY,
  action_id TEXT NOT NULL UNIQUE,
  accelerator TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('function','category')),
  target_category_id TEXT REFERENCES library_categories(id) ON DELETE SET NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  last_registration_status TEXT NOT NULL DEFAULT 'unknown',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shortcuts_accelerator ON shortcut_bindings(accelerator);

CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  result_code TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_events(created_at DESC);

-- Search indexes never include password values; credential metadata may be indexed.
CREATE VIRTUAL TABLE IF NOT EXISTS history_fts USING fts5(
  search_preview,
  search_text,
  search_url,
  source_app_name,
  content='clipboard_history',
  content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS history_fts_ai AFTER INSERT ON clipboard_history
BEGIN
  INSERT INTO history_fts(rowid, search_preview, search_text, search_url, source_app_name)
  VALUES (new.rowid, COALESCE(new.search_preview,''), COALESCE(new.search_text,''), COALESCE(new.search_url,''), COALESCE(new.source_app_name,''));
END;

CREATE TRIGGER IF NOT EXISTS history_fts_ad AFTER DELETE ON clipboard_history
BEGIN
  INSERT INTO history_fts(history_fts, rowid, search_preview, search_text, search_url, source_app_name)
  VALUES ('delete', old.rowid, COALESCE(old.search_preview,''), COALESCE(old.search_text,''), COALESCE(old.search_url,''), COALESCE(old.source_app_name,''));
END;

CREATE TRIGGER IF NOT EXISTS history_fts_au AFTER UPDATE ON clipboard_history
BEGIN
  INSERT INTO history_fts(history_fts, rowid, search_preview, search_text, search_url, source_app_name)
  VALUES ('delete', old.rowid, COALESCE(old.search_preview,''), COALESCE(old.search_text,''), COALESCE(old.search_url,''), COALESCE(old.source_app_name,''));
  INSERT INTO history_fts(rowid, search_preview, search_text, search_url, source_app_name)
  VALUES (new.rowid, COALESCE(new.search_preview,''), COALESCE(new.search_text,''), COALESCE(new.search_url,''), COALESCE(new.source_app_name,''));
END;

CREATE VIRTUAL TABLE IF NOT EXISTS library_fts USING fts5(
  title,
  description,
  content_text,
  url,
  content='library_items',
  content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS library_fts_ai AFTER INSERT ON library_items
BEGIN
  INSERT INTO library_fts(rowid, title, description, content_text, url)
  VALUES (new.rowid, new.title, COALESCE(new.description,''), COALESCE(new.content_text,''), COALESCE(new.url,''));
END;

CREATE TRIGGER IF NOT EXISTS library_fts_ad AFTER DELETE ON library_items
BEGIN
  INSERT INTO library_fts(library_fts, rowid, title, description, content_text, url)
  VALUES ('delete', old.rowid, old.title, COALESCE(old.description,''), COALESCE(old.content_text,''), COALESCE(old.url,''));
END;

CREATE TRIGGER IF NOT EXISTS library_fts_au AFTER UPDATE ON library_items
BEGIN
  INSERT INTO library_fts(library_fts, rowid, title, description, content_text, url)
  VALUES ('delete', old.rowid, old.title, COALESCE(old.description,''), COALESCE(old.content_text,''), COALESCE(old.url,''));
  INSERT INTO library_fts(rowid, title, description, content_text, url)
  VALUES (new.rowid, new.title, COALESCE(new.description,''), COALESCE(new.content_text,''), COALESCE(new.url,''));
END;
