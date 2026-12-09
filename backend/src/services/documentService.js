const { Document } = require('../models/Document');
const { DocumentPermission } = require('../models/DocumentPermission');
const { AuditLog } = require('../models/AuditLog');
const { validateUploadedFile } = require('../utils/fileValidation');
const { generateStorageKey } = require('./storageService');
const AppError = require('../utils/AppError');

/**
 * Validates, stores privately, and persists metadata for an uploaded document.
 * Cleans up the private storage object if SQLite persistence fails.
 */
async function createDocument({ ownerId, title, description, file, storageService, auditService }) {
  const validation = validateUploadedFile(file);
  if (!validation.valid) {
    throw new AppError(validation.message, 400, 'INVALID_FILE');
  }

  const storageKey = generateStorageKey();

  await storageService.putObject({
    storageKey,
    buffer: file.buffer,
    mimeType: file.mimetype,
  });

  try {
    const saveWork = (_tx, appendAudit) => {
      const doc = Document.create({
        title: title.trim(),
        description: (description || '').trim(),
        ownerId,
        originalFilename: validation.sanitizedFilename,
        storageKey,
        mimeType: file.mimetype,
        fileSize: file.size,
        checksum: validation.checksum,
        status: 'ACTIVE',
      });

      if (appendAudit) {
        appendAudit({
          actorId: ownerId,
          action: 'DOCUMENT_UPLOAD',
          documentId: doc.id,
          outcome: 'SUCCESS',
          metadata: {
            title: doc.title,
            mimeType: doc.mimeType,
            fileSize: doc.fileSize,
          },
        });
      }

      return doc;
    };

    if (auditService) {
      return await auditService.runWithAuditTransaction(saveWork);
    }
    return saveWork(null, null);
  } catch (err) {
    // Prevent orphaned objects in private storage if metadata or audit persistence fails
    try {
      await storageService.deleteObject(storageKey);
    } catch (cleanupErr) {
      console.error('[documents] Orphaned storage cleanup failed:', cleanupErr.message);
    }
    throw err;
  }
}

async function listOwnedDocuments({ ownerId, search = '', mimeType = '' }) {
  return Document.findOwned({ ownerId, search, mimeType });
}

/**
 * Deletes the private storage object first and then marks document metadata DELETED.
 * If storage deletion fails, metadata stays ACTIVE so the user can retry without inconsistency.
 */
async function deleteOwnedDocument({ document, actorId, storageService, auditService }) {
  await storageService.deleteObject(document.storageKey);

  const deleteWork = (_tx, appendAudit) => {
    const updatedCount = Document.markDeleted({
      id: document.id,
      ownerId: document.ownerId,
    });

    if (updatedCount !== 1) {
      throw new AppError('Failed to finalize document deletion.', 500, 'DELETION_INCOMPLETE');
    }

    DocumentPermission.revokeAllForDocument(document.id);

    if (appendAudit) {
      appendAudit({
        actorId: actorId || document.ownerId,
        action: 'DOCUMENT_DELETE',
        documentId: document.id,
        outcome: 'SUCCESS',
        metadata: {
          title: document.title,
        },
      });
    }
  };

  if (auditService) {
    await auditService.runWithAuditTransaction(deleteWork);
  } else {
    deleteWork(null, null);
  }
}

async function listRecentlyAccessedDocuments({ userId, limit = 6 }) {
  const logs = AuditLog.findRecentSuccessDocAccesses(userId, 30);

  const seenIds = [];
  const lastAccessedByDoc = new Map();
  for (const log of logs) {
    const idStr = log.document_id;
    if (!lastAccessedByDoc.has(idStr)) {
      seenIds.push(idStr);
      lastAccessedByDoc.set(idStr, { accessedAt: log.created_at, action: log.action });
    }
    if (seenIds.length >= limit * 2) break;
  }

  if (seenIds.length === 0) return [];

  const docs = Document.findActiveByIds(seenIds);
  const activePerms = DocumentPermission.findActiveByDocumentsAndUser(seenIds, userId);

  const permByDoc = new Map(activePerms.map((p) => [p.document_id, p.permission_type]));
  const docById = new Map(docs.map((d) => [d.id, d]));

  const results = [];
  for (const docId of seenIds) {
    const doc = docById.get(docId);
    if (!doc) continue;

    const isOwner = doc.ownerId === userId;
    const sharedPermission = permByDoc.get(docId);
    if (!isOwner && !sharedPermission) continue; // Exclude revoked docs immediately

    const accessMeta = lastAccessedByDoc.get(docId);
    results.push({
      ...doc,
      accessLevel: isOwner ? 'OWNER' : sharedPermission,
      lastAccessedAt: accessMeta.accessedAt,
      lastAction: accessMeta.action,
    });
    if (results.length >= limit) break;
  }

  return results;
}

module.exports = {
  createDocument,
  listOwnedDocuments,
  deleteOwnedDocument,
  listRecentlyAccessedDocuments,
};
