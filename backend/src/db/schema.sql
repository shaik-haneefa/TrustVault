-- TrustVault SQLite Relational Schema
-- Database file: backend/data/trustvault.sqlite

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  applied_at TEXT NOT NULL
);

-- 1. Registered Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 80),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- 2. Private Documents Metadata (binary files live in private storage, never public folders)
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 150),
  description TEXT NOT NULL DEFAULT '',
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (
    mime_type IN (
      'application/pdf',
      'image/png',
      'image/jpeg',
      'text/plain',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
  ),
  file_size INTEGER NOT NULL CHECK (file_size >= 1 AND file_size <= 10485760),
  storage_path TEXT NOT NULL UNIQUE,
  checksum TEXT NOT NULL CHECK (length(checksum) = 64),
  current_version INTEGER NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DELETED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_documents_owner_status_created
  ON documents(owner_id, status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_storage_path
  ON documents(storage_path);

-- 2b. Immutable Document Version History
CREATE TABLE IF NOT EXISTS document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  uploaded_by TEXT DEFAULT NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (
    mime_type IN (
      'application/pdf',
      'image/png',
      'image/jpeg',
      'text/plain',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
  ),
  file_size INTEGER NOT NULL CHECK (file_size >= 1 AND file_size <= 10485760),
  storage_path TEXT NOT NULL UNIQUE,
  checksum TEXT NOT NULL CHECK (length(checksum) = 64),
  created_at TEXT NOT NULL,
  UNIQUE(document_id, version_number),
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_doc_versions_doc_ver
  ON document_versions(document_id, version_number DESC);

-- 3. Document Permissions (preserves historical revoked grants while enforcing 1 active grant per recipient/doc)
CREATE TABLE IF NOT EXISTS document_permissions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  shared_with_user_id TEXT NOT NULL,
  permission_type TEXT NOT NULL CHECK (permission_type IN ('VIEW', 'DOWNLOAD', 'EDIT')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  revoked_at TEXT DEFAULT NULL,
  revoked_by TEXT DEFAULT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (shared_with_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (revoked_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Partial unique index: prevents duplicate active shares while preserving revoked rows for history
CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_perm_unique_active
  ON document_permissions(document_id, shared_with_user_id)
  WHERE is_active = 1;

CREATE INDEX IF NOT EXISTS idx_doc_perm_recipient_active
  ON document_permissions(shared_with_user_id, is_active, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_doc_perm_doc_active
  ON document_permissions(document_id, is_active, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_doc_perm_doc_revoked
  ON document_permissions(document_id, is_active, revoked_at DESC);

-- 4. Tamper-Evident Audit Chain Head State (detects tail deletion)
CREATE TABLE IF NOT EXISTS audit_chain_state (
  id TEXT PRIMARY KEY,
  last_sequence INTEGER NOT NULL DEFAULT 0,
  last_hash TEXT NOT NULL
);

-- 5. Append-Only Tamper-Evident Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  sequence_number INTEGER NOT NULL UNIQUE CHECK (sequence_number >= 1),
  actor_id TEXT DEFAULT NULL,
  document_id TEXT DEFAULT NULL,
  target_user_id TEXT DEFAULT NULL,
  action TEXT NOT NULL CHECK (
    action IN (
      'LOGIN_SUCCESS',
      'LOGIN_FAILURE',
      'LOGOUT',
      'DOCUMENT_UPLOAD',
      'DOCUMENT_VIEW',
      'DOCUMENT_DOWNLOAD',
      'DOCUMENT_UPDATE',
      'DOCUMENT_DELETE',
      'DOCUMENT_SHARE',
      'PERMISSION_UPDATED',
      'ACCESS_REVOKED',
      'UNAUTHORIZED_ACCESS_ATTEMPT',
      'UNAUTHORIZED_DOWNLOAD_ATTEMPT',
      'UNAUTHORIZED_EDIT_ATTEMPT',
      'UNAUTHORIZED_PERMISSION_CHANGE'
    )
  ),
  outcome TEXT NOT NULL CHECK (outcome IN ('SUCCESS', 'FAILURE', 'DENIED')),
  details TEXT NOT NULL DEFAULT '{}',
  previous_hash TEXT NOT NULL CHECK (length(previous_hash) = 64),
  current_hash TEXT NOT NULL CHECK (length(current_hash) = 64),
  created_at TEXT NOT NULL,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL,
  FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_audit_logs_sequence
  ON audit_logs(sequence_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_audit_logs_event_id
  ON audit_logs(event_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_document_seq
  ON audit_logs(document_id, sequence_number DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_seq
  ON audit_logs(actor_id, sequence_number DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created
  ON audit_logs(action, created_at DESC);

-- 6. Persistent Express Sessions
CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  sess TEXT NOT NULL,
  expire INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_expire
  ON sessions(expire);
