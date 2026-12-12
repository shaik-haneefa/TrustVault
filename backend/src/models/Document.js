const crypto = require('crypto');
const path = require('path');
const { getDatabase } = require('../config/db');

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function toSafeDocument(row) {
  if (!row) return null;
  return {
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
  };
}

function wrapInternalDocument(row) {
  if (!row) return null;
  const safe = toSafeDocument(row);
  return {
    ...safe,
    _id: row.id,
    storageKey: row.storage_path,
    storedName: row.stored_name,
    toSafeObject() {
      return toSafeDocument(row);
    },
  };
}

const Document = {
  create({
    title,
    description = '',
    ownerId,
    originalFilename,
    storageKey,
    mimeType,
    fileSize,
    checksum,
    status = 'ACTIVE',
  }) {
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      throw new Error('Unsupported document MIME type.');
    }
    if (!Number.isInteger(fileSize) || fileSize < 1 || fileSize > MAX_FILE_SIZE_BYTES) {
      throw new Error('File size is invalid.');
    }
    if (!/^[a-f0-9]{64}$/i.test(checksum || '')) {
      throw new Error('Invalid SHA-256 checksum format.');
    }

    const db = getDatabase();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const storedName = path.posix.basename(storageKey);

    db.prepare(
      `INSERT INTO documents (
         id, owner_id, title, description, original_name, stored_name,
         mime_type, file_size, storage_path, checksum, current_version, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    ).run(
      id,
      ownerId,
      title.trim(),
      (description || '').trim(),
      originalFilename.trim(),
      storedName,
      mimeType,
      fileSize,
      storageKey,
      checksum,
      status,
      now,
      now
    );

    const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
    return toSafeDocument(row);
  },

  findById(id, { includeStorage = false } = {}) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
    if (!row) return null;
    return includeStorage ? wrapInternalDocument(row) : toSafeDocument(row);
  },

  findActiveById(id, { includeStorage = false } = {}) {
    const db = getDatabase();
    const row = db
      .prepare("SELECT * FROM documents WHERE id = ? AND status = 'ACTIVE'")
      .get(id);
    if (!row) return null;
    return includeStorage ? wrapInternalDocument(row) : toSafeDocument(row);
  },

  findOwned({ ownerId, search = '', mimeType = '' }) {
    const db = getDatabase();
    const conditions = ['owner_id = ?', "status = 'ACTIVE'"];
    const params = [ownerId];

    if (mimeType && typeof mimeType === 'string') {
      conditions.push('mime_type = ?');
      params.push(mimeType);
    }

    if (search && typeof search === 'string' && search.trim().length > 0) {
      const pattern = `%${escapeLikePattern(search.trim().slice(0, 100))}%`;
      conditions.push(
        "(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR original_name LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern);
    }

    const rows = db
      .prepare(
        `SELECT * FROM documents
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC`
      )
      .all(...params);

    return rows.map(toSafeDocument);
  },

  findOwnedIds(ownerId, { activeOnly = false } = {}) {
    const db = getDatabase();
    const sql = activeOnly
      ? "SELECT id FROM documents WHERE owner_id = ? AND status = 'ACTIVE'"
      : 'SELECT id FROM documents WHERE owner_id = ?';
    return db.prepare(sql).all(ownerId).map((r) => r.id);
  },

  findActiveByIds(ids) {
    if (!Array.isArray(ids) || ids.length === 0) return [];
    const db = getDatabase();
    const placeholders = ids.map(() => '?').join(', ');
    const rows = db
      .prepare(`SELECT * FROM documents WHERE id IN (${placeholders}) AND status = 'ACTIVE'`)
      .all(...ids);
    return rows.map(toSafeDocument);
  },

  markDeleted({ id, ownerId }) {
    const db = getDatabase();
    const now = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE documents
         SET status = 'DELETED', updated_at = ?
         WHERE id = ? AND owner_id = ? AND status = 'ACTIVE'`
      )
      .run(now, id, ownerId);
    return result.changes;
  },

  updateActiveVersion({
    id,
    originalFilename,
    storageKey,
    mimeType,
    fileSize,
    checksum,
    nextVersion,
    expectedVersion = null,
    updatedAt = null,
  }) {
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      throw new Error('Unsupported document MIME type.');
    }
    if (!Number.isInteger(fileSize) || fileSize < 1 || fileSize > MAX_FILE_SIZE_BYTES) {
      throw new Error('File size is invalid.');
    }
    if (!/^[a-f0-9]{64}$/i.test(checksum || '')) {
      throw new Error('Invalid SHA-256 checksum format.');
    }
    if (!Number.isInteger(nextVersion) || nextVersion < 2) {
      throw new Error('Next version number must be an integer >= 2.');
    }

    const db = getDatabase();
    const now = updatedAt || new Date().toISOString();
    const storedName = path.posix.basename(storageKey);

    const conditions = ['id = ?', "status = 'ACTIVE'"];
    const params = [
      originalFilename.trim(),
      storedName,
      mimeType,
      fileSize,
      storageKey,
      checksum,
      nextVersion,
      now,
      id,
    ];

    if (expectedVersion !== null && expectedVersion !== undefined) {
      conditions.push('current_version = ?');
      params.push(expectedVersion);
    }

    const result = db
      .prepare(
        `UPDATE documents
         SET original_name = ?, stored_name = ?, mime_type = ?, file_size = ?,
             storage_path = ?, checksum = ?, current_version = ?, updated_at = ?
         WHERE ${conditions.join(' AND ')}`
      )
      .run(...params);

    if (result.changes !== 1) return null;
    return this.findActiveById(id);
  },
};

module.exports = {
  Document,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  toSafeDocument,
};
