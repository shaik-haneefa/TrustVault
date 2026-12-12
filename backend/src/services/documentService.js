const { getDatabase } = require('../config/db');
const { Document } = require('../models/Document');
const { DocumentVersion } = require('../models/DocumentVersion');
const { DocumentPermission } = require('../models/DocumentPermission');
const { AuditLog } = require('../models/AuditLog');
const { validateUploadedFile } = require('../utils/fileValidation');
const { generateStorageKey } = require('./storageService');
const AppError = require('../utils/AppError');

/**
 * Validates, stores privately, and persists metadata + initial version (v1) for an uploaded document.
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

      DocumentVersion.create({
        documentId: doc.id,
        versionNumber: 1,
        uploadedBy: ownerId,
        originalFilename: validation.sanitizedFilename,
        storageKey,
        mimeType: file.mimetype,
        fileSize: file.size,
        checksum: validation.checksum,
        createdAt: doc.createdAt,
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
            versionNumber: 1,
          },
        });
      }

      return doc;
    };

    if (auditService) {
      return await auditService.runWithAuditTransaction(saveWork);
    }
    const db = getDatabase();
    return db.transaction(() => saveWork(db, null)).immediate();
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

/**
 * Validates, writes an immutable replacement version under a new storage key,
 * re-verifies EDIT permission & expectedVersion inside BEGIN IMMEDIATE, and records DOCUMENT_UPDATE.
 * Cleans up the newly uploaded object if the transaction fails or permission was revoked mid-upload.
 */
async function uploadDocumentVersion({
  documentId,
  actorId,
  file,
  expectedVersion = null,
  storageService,
  auditService,
}) {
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
    const updateWork = (_tx, appendAudit) => {
      const doc = Document.findActiveById(documentId, { includeStorage: true });
      if (!doc) {
        throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
      }

      if (doc.ownerId !== actorId) {
        const activePerm = DocumentPermission.findActive({
          documentId: doc.id,
          sharedWithUserId: actorId,
        });

        if (!activePerm || activePerm.permission !== 'EDIT') {
          const authErr = new AppError(
            'You do not have active EDIT permission to update this document.',
            403,
            'ACCESS_DENIED'
          );
          authErr.deniedAuditReason = activePerm ? 'EDIT_NOT_ALLOWED' : 'REVOKED_DURING_UPLOAD';
          throw authErr;
        }
      }

      const currentVersion = doc.currentVersion || 1;
      if (
        expectedVersion !== null &&
        expectedVersion !== undefined &&
        currentVersion !== expectedVersion
      ) {
        throw new AppError(
          `Version conflict: document is currently at version ${currentVersion}. Refresh before uploading.`,
          409,
          'VERSION_CONFLICT'
        );
      }

      const nextVersion = currentVersion + 1;
      const now = new Date().toISOString();

      const version = DocumentVersion.create({
        documentId: doc.id,
        versionNumber: nextVersion,
        uploadedBy: actorId,
        originalFilename: validation.sanitizedFilename,
        storageKey,
        mimeType: file.mimetype,
        fileSize: file.size,
        checksum: validation.checksum,
        createdAt: now,
      });

      const updatedDocument = Document.updateActiveVersion({
        id: doc.id,
        originalFilename: validation.sanitizedFilename,
        storageKey,
        mimeType: file.mimetype,
        fileSize: file.size,
        checksum: validation.checksum,
        nextVersion,
        expectedVersion: currentVersion,
        updatedAt: now,
      });

      if (!updatedDocument) {
        throw new AppError(
          'Concurrent update detected while advancing document version. Please retry.',
          409,
          'VERSION_CONFLICT'
        );
      }

      if (appendAudit) {
        appendAudit({
          actorId,
          action: 'DOCUMENT_UPDATE',
          documentId: doc.id,
          outcome: 'SUCCESS',
          metadata: {
            title: doc.title,
            previousVersion: currentVersion,
            newVersion: nextVersion,
            mimeType: file.mimetype,
            fileSize: file.size,
          },
        });
      }

      return { document: updatedDocument, version };
    };

    if (auditService) {
      return await auditService.runWithAuditTransaction(updateWork);
    }
    const db = getDatabase();
    return db.transaction(() => updateWork(db, null)).immediate();
  } catch (err) {
    try {
      await storageService.deleteObject(storageKey);
    } catch (cleanupErr) {
      console.error('[documents] Failed version upload storage cleanup failed:', cleanupErr.message);
    }

    if (err && err.deniedAuditReason && auditService) {
      await auditService
        .recordEvent({
          actorId,
          action: 'UNAUTHORIZED_EDIT_ATTEMPT',
          documentId,
          outcome: 'DENIED',
          metadata: {
            reason: err.deniedAuditReason,
          },
        })
        .catch((auditErr) => {
          console.error('[audit] Failed to log UNAUTHORIZED_EDIT_ATTEMPT:', auditErr.message);
        });
    }

    throw err;
  }
}

async function listOwnedDocuments({ ownerId, search = '', mimeType = '' }) {
  return Document.findOwned({ ownerId, search, mimeType });
}

async function listDocumentVersions(documentId) {
  return DocumentVersion.listByDocument(documentId);
}

/**
 * Safely deletes a document:
 * 1. Collects current and all historical version storage keys.
 * 2. Commits DELETED status, revokes permissions, and logs DOCUMENT_DELETE atomically first
 *    so active records can never point to deleted files (and skipped on retry if already DELETED).
 * 3. Deletes private storage objects after commit; supports idempotent owner retry without duplicating audit logs.
 */
async function deleteOwnedDocument({ document, actorId, storageService, auditService }) {
  const storageKeys = Array.from(
    new Set([document.storageKey, ...DocumentVersion.findAllStorageKeys(document.id)].filter(Boolean))
  );

  const alreadyDeleted = document.status === 'DELETED';

  if (!alreadyDeleted) {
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
            versionsCleaned: storageKeys.length,
          },
        });
      }
    };

    if (auditService) {
      await auditService.runWithAuditTransaction(deleteWork);
    } else {
      const db = getDatabase();
      db.transaction(() => deleteWork(db, null)).immediate();
    }
  }

  let failedCleanups = 0;
  for (const key of storageKeys) {
    try {
      await storageService.deleteObject(key);
    } catch (cleanupErr) {
      failedCleanups += 1;
      console.error(`[documents] Post-commit storage cleanup failed for document ${document.id}:`, cleanupErr.message);
    }
  }

  if (failedCleanups > 0) {
    throw new AppError(
      'Document was deleted and all access revoked, but private storage cleanup did not complete. Retry deletion to finish cleanup.',
      502,
      'STORAGE_CLEANUP_INCOMPLETE'
    );
  }

  return {
    alreadyDeleted,
    message: alreadyDeleted
      ? 'Remaining private storage cleanup completed.'
      : 'Document deleted successfully.',
  };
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
  uploadDocumentVersion,
  listOwnedDocuments,
  listDocumentVersions,
  deleteOwnedDocument,
  listRecentlyAccessedDocuments,
};
