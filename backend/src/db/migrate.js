const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const INITIAL_MIGRATION_NAME = '001_initial_sqlite_schema';
const EDIT_VERSIONS_MIGRATION_NAME = '002_edit_permission_and_document_versions';

function hasColumn(db, tableName, columnName) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return cols.some((c) => c.name === columnName);
}

function tableSqlIncludes(db, tableName, needle) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName);
  return Boolean(row && typeof row.sql === 'string' && row.sql.includes(needle));
}

function createDocumentVersionsSchema(db) {
  db.exec(`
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
  `);
}

function rebuildDocumentPermissionsTable(db) {
  db.exec(`
    CREATE TABLE document_permissions_new (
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

    INSERT INTO document_permissions_new (
      id, document_id, owner_id, shared_with_user_id, permission_type,
      is_active, revoked_at, revoked_by, created_at, updated_at
    )
    SELECT
      id, document_id, owner_id, shared_with_user_id, permission_type,
      is_active, revoked_at, revoked_by, created_at, updated_at
    FROM document_permissions;

    DROP TABLE document_permissions;
    ALTER TABLE document_permissions_new RENAME TO document_permissions;

    CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_perm_unique_active
      ON document_permissions(document_id, shared_with_user_id)
      WHERE is_active = 1;

    CREATE INDEX IF NOT EXISTS idx_doc_perm_recipient_active
      ON document_permissions(shared_with_user_id, is_active, updated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_doc_perm_doc_active
      ON document_permissions(document_id, is_active, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_doc_perm_doc_revoked
      ON document_permissions(document_id, is_active, revoked_at DESC);
  `);
}

function rebuildAuditLogsTable(db) {
  // Rebuilds CHECK constraint while copying every historical row verbatim (preserves sequences, timestamps, and hashes)
  db.exec(`
    CREATE TABLE audit_logs_new (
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

    INSERT INTO audit_logs_new (
      id, event_id, sequence_number, actor_id, document_id, target_user_id,
      action, outcome, details, previous_hash, current_hash, created_at
    )
    SELECT
      id, event_id, sequence_number, actor_id, document_id, target_user_id,
      action, outcome, details, previous_hash, current_hash, created_at
    FROM audit_logs;

    DROP TABLE audit_logs;
    ALTER TABLE audit_logs_new RENAME TO audit_logs;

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
  `);
}

function backfillMissingVersionOneRecords(db) {
  const missingDocs = db
    .prepare(
      `SELECT
         d.id,
         d.owner_id,
         d.original_name,
         d.stored_name,
         d.mime_type,
         d.file_size,
         d.storage_path,
         d.checksum,
         d.created_at,
         (
           SELECT al.actor_id
           FROM audit_logs al
           WHERE al.document_id = d.id AND al.action = 'DOCUMENT_UPLOAD'
           ORDER BY al.sequence_number ASC
           LIMIT 1
         ) AS audited_uploader_id
       FROM documents d
       WHERE NOT EXISTS (
         SELECT 1
         FROM document_versions dv
         WHERE dv.document_id = d.id AND dv.version_number = 1
       )`
    )
    .all();

  if (missingDocs.length === 0) {
    return 0;
  }

  const insertVersion = db.prepare(
    `INSERT INTO document_versions (
       id, document_id, version_number, uploaded_by,
       original_name, stored_name, mime_type, file_size,
       storage_path, checksum, created_at
     ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const doc of missingDocs) {
    const uploadedBy = doc.audited_uploader_id || doc.owner_id;
    insertVersion.run(
      crypto.randomUUID(),
      doc.id,
      uploadedBy,
      doc.original_name,
      doc.stored_name,
      doc.mime_type,
      doc.file_size,
      doc.storage_path,
      doc.checksum,
      doc.created_at
    );
  }

  return missingDocs.length;
}

/**
 * Applies the TrustVault SQLite schema and incremental migrations idempotently
 * with explicit foreign-key integrity validation.
 */
function runMigrations(db) {
  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const applyInitial = db.transaction(() => {
    db.exec(schemaSql);

    const existingInitial = db
      .prepare('SELECT id FROM schema_migrations WHERE name = ?')
      .get(INITIAL_MIGRATION_NAME);

    if (!existingInitial) {
      db.prepare('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)').run(
        INITIAL_MIGRATION_NAME,
        new Date().toISOString()
      );
    }
  });

  applyInitial.immediate();

  const needsDocCol = !hasColumn(db, 'documents', 'current_version');
  const needsPermsRebuild = !tableSqlIncludes(db, 'document_permissions', "'EDIT'");
  const needsAuditRebuild = !tableSqlIncludes(db, 'audit_logs', "'DOCUMENT_UPDATE'");
  const existingEditMig = db
    .prepare('SELECT id FROM schema_migrations WHERE name = ?')
    .get(EDIT_VERSIONS_MIGRATION_NAME);

  // Disable foreign_keys OUTSIDE the rebuild transaction per SQLite migration requirements
  db.pragma('foreign_keys = OFF');
  let postCommitViolations = [];
  try {
    const applyPhase1Migration = db.transaction(() => {
      if (needsDocCol) {
        db.exec(
          'ALTER TABLE documents ADD COLUMN current_version INTEGER NOT NULL DEFAULT 1 CHECK (current_version >= 1)'
        );
      }

      createDocumentVersionsSchema(db);
      backfillMissingVersionOneRecords(db);

      if (needsPermsRebuild) {
        rebuildDocumentPermissionsTable(db);
      }

      if (needsAuditRebuild) {
        rebuildAuditLogsTable(db);
      }

      if (!existingEditMig) {
        db.prepare('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)').run(
          EDIT_VERSIONS_MIGRATION_NAME,
          new Date().toISOString()
        );
      }

      // Check foreign-key integrity INSIDE the transaction BEFORE commit; throwing triggers automatic ROLLBACK
      const inTxViolations = db.pragma('foreign_key_check');
      if (Array.isArray(inTxViolations) && inTxViolations.length > 0) {
        throw new Error(
          `SQLite foreign-key check failed inside migration transaction (${inTxViolations.length} violation(s)); rolling back.`
        );
      }
    });

    applyPhase1Migration.immediate();

    // Run another foreign_key_check AFTER commit while still outside transaction
    postCommitViolations = db.pragma('foreign_key_check');
  } finally {
    db.pragma('foreign_keys = ON');
  }

  if (Array.isArray(postCommitViolations) && postCommitViolations.length > 0) {
    throw new Error(
      `SQLite foreign-key validation failed after migration commit (${postCommitViolations.length} violation(s)).`
    );
  }
}

module.exports = {
  runMigrations,
  INITIAL_MIGRATION_NAME,
  EDIT_VERSIONS_MIGRATION_NAME,
};
