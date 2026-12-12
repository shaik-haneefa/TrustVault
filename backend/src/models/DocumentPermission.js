const crypto = require('crypto');
const { getDatabase } = require('../config/db');

const PERMISSION_LEVELS = ['VIEW', 'DOWNLOAD', 'EDIT'];

function toSafePermission(row) {
  if (!row) return null;
  const hasRecipientDetails = Boolean(row.recipient_email);

  return {
    id: row.id,
    documentId: row.document_id,
    ownerId: row.owner_id,
    sharedWithUser: hasRecipientDetails
      ? {
          id: row.shared_with_user_id,
          name: row.recipient_name,
          email: row.recipient_email,
        }
      : { id: row.shared_with_user_id },
    permission: row.permission_type,
    isActive: Boolean(row.is_active),
    revokedAt: row.revoked_at || null,
    revokedBy: row.revoked_by || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SELECT_WITH_RECIPIENT = `
  SELECT
    dp.id,
    dp.document_id,
    dp.owner_id,
    dp.shared_with_user_id,
    dp.permission_type,
    dp.is_active,
    dp.revoked_at,
    dp.revoked_by,
    dp.created_at,
    dp.updated_at,
    u.name AS recipient_name,
    u.email AS recipient_email
  FROM document_permissions dp
  LEFT JOIN users u ON u.id = dp.shared_with_user_id
`;

const DocumentPermission = {
  findActive({ documentId, sharedWithUserId }) {
    const db = getDatabase();
    const row = db
      .prepare(
        `${SELECT_WITH_RECIPIENT}
         WHERE dp.document_id = ? AND dp.shared_with_user_id = ? AND dp.is_active = 1`
      )
      .get(documentId, sharedWithUserId);
    return toSafePermission(row);
  },

  findByIdAndDocument(permissionId, documentId, { activeOnly = false } = {}) {
    const db = getDatabase();
    const activeClause = activeOnly ? ' AND dp.is_active = 1' : '';
    const row = db
      .prepare(
        `${SELECT_WITH_RECIPIENT}
         WHERE dp.id = ? AND dp.document_id = ?${activeClause}`
      )
      .get(permissionId, documentId);
    return toSafePermission(row);
  },

  findAllForDocument(documentId) {
    const db = getDatabase();
    const rows = db
      .prepare(
        `${SELECT_WITH_RECIPIENT}
         WHERE dp.document_id = ?
         ORDER BY dp.created_at DESC`
      )
      .all(documentId);
    return rows.map(toSafePermission);
  },

  listByDocumentSplit(documentId) {
    const db = getDatabase();
    const activeRows = db
      .prepare(
        `${SELECT_WITH_RECIPIENT}
         WHERE dp.document_id = ? AND dp.is_active = 1
         ORDER BY dp.created_at DESC`
      )
      .all(documentId);

    const historyRows = db
      .prepare(
        `${SELECT_WITH_RECIPIENT}
         WHERE dp.document_id = ? AND dp.is_active = 0
         ORDER BY dp.revoked_at DESC, dp.updated_at DESC`
      )
      .all(documentId);

    return {
      active: activeRows.map(toSafePermission),
      history: historyRows.map(toSafePermission),
    };
  },

  listSharedWithUser(userId) {
    const db = getDatabase();
    const rows = db
      .prepare(
        `SELECT
           dp.id AS permission_id,
           dp.permission_type,
           dp.updated_at AS shared_at,
           d.id,
           d.title,
           d.description,
           d.owner_id,
           d.original_name,
           d.mime_type,
           d.file_size,
           d.checksum,
           d.current_version,
           d.status,
           d.created_at,
           d.updated_at,
           owner.name AS owner_name,
           owner.email AS owner_email
         FROM document_permissions dp
         INNER JOIN documents d ON d.id = dp.document_id
         LEFT JOIN users owner ON owner.id = dp.owner_id
         WHERE dp.shared_with_user_id = ?
           AND dp.is_active = 1
           AND d.status = 'ACTIVE'
         ORDER BY dp.updated_at DESC`
      )
      .all(userId);

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      ownerId: row.owner_id,
      originalFilename: row.original_name,
      mimeType: row.mime_type,
      fileSize: row.file_size,
      checksum: row.checksum,
      currentVersion: row.current_version || 1,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      permission: row.permission_type,
      permissionId: row.permission_id,
      sharedAt: row.shared_at,
      owner: row.owner_email
        ? {
            id: row.owner_id,
            name: row.owner_name,
            email: row.owner_email,
          }
        : null,
    }));
  },

  listActiveSharedOutByOwner(ownerId) {
    const db = getDatabase();
    return db
      .prepare(
        `SELECT dp.id, dp.document_id
         FROM document_permissions dp
         INNER JOIN documents d ON d.id = dp.document_id
         WHERE dp.owner_id = ?
           AND dp.is_active = 1
           AND d.status = 'ACTIVE'`
      )
      .all(ownerId);
  },

  findActiveByDocumentsAndUser(documentIds, sharedWithUserId) {
    if (!Array.isArray(documentIds) || documentIds.length === 0) return [];
    const db = getDatabase();
    const placeholders = documentIds.map(() => '?').join(', ');
    return db
      .prepare(
        `SELECT document_id, permission_type
         FROM document_permissions
         WHERE document_id IN (${placeholders})
           AND shared_with_user_id = ?
           AND is_active = 1`
      )
      .all(...documentIds, sharedWithUserId);
  },

  create({ documentId, ownerId, sharedWithUserId, permission }) {
    if (!PERMISSION_LEVELS.includes(permission)) {
      throw new Error('Permission must be VIEW, DOWNLOAD, or EDIT.');
    }
    const db = getDatabase();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO document_permissions (
         id, document_id, owner_id, shared_with_user_id, permission_type,
         is_active, revoked_at, revoked_by, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, 1, NULL, NULL, ?, ?)`
    ).run(id, documentId, ownerId, sharedWithUserId, permission, now, now);

    return this.findByIdAndDocument(id, documentId);
  },

  updateActivePermission({ permissionId, documentId, permission }) {
    if (!PERMISSION_LEVELS.includes(permission)) {
      throw new Error('Permission must be VIEW, DOWNLOAD, or EDIT.');
    }
    const db = getDatabase();
    const now = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE document_permissions
         SET permission_type = ?, updated_at = ?
         WHERE id = ? AND document_id = ? AND is_active = 1`
      )
      .run(permission, now, permissionId, documentId);

    if (result.changes !== 1) return null;
    return this.findByIdAndDocument(permissionId, documentId, { activeOnly: true });
  },

  revokeActivePermission({ permissionId, documentId, revokedBy }) {
    const db = getDatabase();
    const now = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE document_permissions
         SET is_active = 0, revoked_at = ?, revoked_by = ?, updated_at = ?
         WHERE id = ? AND document_id = ? AND is_active = 1`
      )
      .run(now, revokedBy, now, permissionId, documentId);

    if (result.changes !== 1) return null;
    return this.findByIdAndDocument(permissionId, documentId);
  },

  revokeAllForDocument(documentId) {
    const db = getDatabase();
    const now = new Date().toISOString();
    return db
      .prepare(
        `UPDATE document_permissions
         SET is_active = 0, revoked_at = ?, updated_at = ?
         WHERE document_id = ? AND is_active = 1`
      )
      .run(now, now, documentId).changes;
  },
};

module.exports = {
  DocumentPermission,
  PERMISSION_LEVELS,
  toSafePermission,
};
