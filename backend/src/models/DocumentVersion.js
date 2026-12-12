const crypto = require('crypto');
const path = require('path');
const { getDatabase } = require('../config/db');
const { ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES } = require('./Document');

function toSafeVersion(row) {
  if (!row) return null;
  const hasUploaderDetails = Boolean(row.uploader_email);

  return {
    id: row.id,
    documentId: row.document_id,
    versionNumber: row.version_number,
    originalFilename: row.original_name,
    mimeType: row.mime_type,
    fileSize: row.file_size,
    checksum: row.checksum,
    createdAt: row.created_at,
    uploadedBy: row.uploaded_by
      ? hasUploaderDetails
        ? {
            id: row.uploaded_by,
            name: row.uploader_name,
            email: row.uploader_email,
          }
        : { id: row.uploaded_by }
      : null,
  };
}

function wrapInternalVersion(row) {
  if (!row) return null;
  const safe = toSafeVersion(row);
  return {
    ...safe,
    storageKey: row.storage_path,
    storedName: row.stored_name,
    toSafeObject() {
      return toSafeVersion(row);
    },
  };
}

const SELECT_WITH_UPLOADER = `
  SELECT
    dv.id,
    dv.document_id,
    dv.version_number,
    dv.uploaded_by,
    dv.original_name,
    dv.stored_name,
    dv.mime_type,
    dv.file_size,
    dv.storage_path,
    dv.checksum,
    dv.created_at,
    u.name AS uploader_name,
    u.email AS uploader_email
  FROM document_versions dv
  LEFT JOIN users u ON u.id = dv.uploaded_by
`;

const DocumentVersion = {
  create({
    documentId,
    versionNumber,
    uploadedBy,
    originalFilename,
    storageKey,
    mimeType,
    fileSize,
    checksum,
    createdAt = null,
  }) {
    if (!Number.isInteger(versionNumber) || versionNumber < 1) {
      throw new Error('Version number must be a positive integer.');
    }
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
    const timestamp = createdAt || new Date().toISOString();
    const storedName = path.posix.basename(storageKey);

    db.prepare(
      `INSERT INTO document_versions (
         id, document_id, version_number, uploaded_by,
         original_name, stored_name, mime_type, file_size,
         storage_path, checksum, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      documentId,
      versionNumber,
      uploadedBy || null,
      originalFilename.trim(),
      storedName,
      mimeType,
      fileSize,
      storageKey,
      checksum,
      timestamp
    );

    const row = db.prepare(`${SELECT_WITH_UPLOADER} WHERE dv.id = ?`).get(id);
    return toSafeVersion(row);
  },

  listByDocument(documentId) {
    const db = getDatabase();
    const rows = db
      .prepare(
        `${SELECT_WITH_UPLOADER}
         WHERE dv.document_id = ?
         ORDER BY dv.version_number DESC`
      )
      .all(documentId);
    return rows.map(toSafeVersion);
  },

  findByDocumentAndVersion(documentId, versionNumber, { includeStorage = false } = {}) {
    if (!Number.isInteger(versionNumber) || versionNumber < 1) {
      return null;
    }
    const db = getDatabase();
    const row = db
      .prepare(
        `${SELECT_WITH_UPLOADER}
         WHERE dv.document_id = ? AND dv.version_number = ?`
      )
      .get(documentId, versionNumber);
    if (!row) return null;
    return includeStorage ? wrapInternalVersion(row) : toSafeVersion(row);
  },

  findAllStorageKeys(documentId) {
    const db = getDatabase();
    const rows = db
      .prepare('SELECT DISTINCT storage_path FROM document_versions WHERE document_id = ?')
      .all(documentId);
    return rows.map((r) => r.storage_path).filter(Boolean);
  },
};

module.exports = {
  DocumentVersion,
  toSafeVersion,
};
