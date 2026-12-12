const User = require('../models/User');
const { DocumentPermission, PERMISSION_LEVELS } = require('../models/DocumentPermission');
const AppError = require('../utils/AppError');

/**
 * Shares an owned document with a registered active user.
 * Prevents self-sharing, unknown recipients, invalid permissions, and duplicate active permissions.
 */
async function shareDocument({ document, ownerId, recipientEmail, permission, auditService }) {
  if (!PERMISSION_LEVELS.includes(permission)) {
    throw new AppError('Permission must be VIEW, DOWNLOAD, or EDIT.', 400, 'INVALID_PERMISSION');
  }

  const normalizedEmail = recipientEmail.trim().toLowerCase();
  const recipient = User.findByEmail(normalizedEmail);
  if (!recipient || !recipient.isActive) {
    throw new AppError('No active registered user found with that email.', 404, 'RECIPIENT_NOT_FOUND');
  }

  if (recipient.id === ownerId) {
    throw new AppError('You cannot share a document with yourself.', 400, 'SELF_SHARE_NOT_ALLOWED');
  }

  const existingActive = DocumentPermission.findActive({
    documentId: document.id,
    sharedWithUserId: recipient.id,
  });

  if (existingActive) {
    throw new AppError(
      'Document is already shared with this user. Update their existing permission instead.',
      409,
      'PERMISSION_ALREADY_EXISTS'
    );
  }

  // Always create a new permission record so historical revoked records remain intact
  const shareWork = (_tx, appendAudit) => {
    try {
      const created = DocumentPermission.create({
        documentId: document.id,
        ownerId,
        sharedWithUserId: recipient.id,
        permission,
      });

      if (appendAudit) {
        appendAudit({
          actorId: ownerId,
          action: 'DOCUMENT_SHARE',
          documentId: document.id,
          targetUserId: recipient.id,
          outcome: 'SUCCESS',
          metadata: {
            permission,
            documentTitle: document.title,
          },
        });
      }

      return created;
    } catch (err) {
      if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new AppError(
          'Document is already shared with this user. Update their existing permission instead.',
          409,
          'PERMISSION_ALREADY_EXISTS'
        );
      }
      throw err;
    }
  };

  if (auditService) {
    return auditService.runWithAuditTransaction(shareWork);
  }
  return shareWork(null, null);
}

/**
 * Lists active documents shared with the authenticated user, including safe owner metadata.
 */
async function listSharedWithUser(userId) {
  return DocumentPermission.listSharedWithUser(userId);
}

async function listDocumentPermissions(documentId) {
  return DocumentPermission.listByDocumentSplit(documentId);
}

/**
 * Atomically updates an active permission between VIEW and DOWNLOAD for a specific document.
 * Prevents cross-document IDOR and cannot overwrite a concurrently revoked permission.
 */
async function updateDocumentPermission({ documentId, permissionId, permission, actorId, auditService }) {
  if (!PERMISSION_LEVELS.includes(permission)) {
    throw new AppError('Permission must be VIEW, DOWNLOAD, or EDIT.', 400, 'INVALID_PERMISSION');
  }

  const updateWork = (_tx, appendAudit) => {
    const existing = DocumentPermission.findByIdAndDocument(permissionId, documentId, {
      activeOnly: true,
    });

    if (!existing) {
      throw new AppError('Active permission record not found for this document.', 404, 'PERMISSION_NOT_FOUND');
    }

    const previousPermission = existing.permission;

    const updated = DocumentPermission.updateActivePermission({
      permissionId,
      documentId,
      permission,
    });

    if (!updated) {
      throw new AppError('Active permission record not found for this document.', 404, 'PERMISSION_NOT_FOUND');
    }

    if (appendAudit) {
      appendAudit({
        actorId: actorId || updated.ownerId,
        action: 'PERMISSION_UPDATED',
        documentId,
        targetUserId: updated.sharedWithUser.id,
        outcome: 'SUCCESS',
        metadata: {
          previousPermission,
          newPermission: permission,
        },
      });
    }

    return updated;
  };

  if (auditService) {
    return auditService.runWithAuditTransaction(updateWork);
  }
  return updateWork(null, null);
}

/**
 * Atomically revokes an active permission while preserving the historical record.
 * Rejects unknown permissions, cross-document IDs, and already-revoked permissions.
 */
async function revokeDocumentPermission({ documentId, permissionId, revokedBy, auditService }) {
  const revokeWork = (_tx, appendAudit) => {
    const revoked = DocumentPermission.revokeActivePermission({
      permissionId,
      documentId,
      revokedBy,
    });

    if (!revoked) {
      const existing = DocumentPermission.findByIdAndDocument(permissionId, documentId);
      if (existing && !existing.isActive) {
        throw new AppError('This permission has already been revoked.', 409, 'PERMISSION_ALREADY_REVOKED');
      }
      throw new AppError('Permission record not found for this document.', 404, 'PERMISSION_NOT_FOUND');
    }

    if (appendAudit) {
      appendAudit({
        actorId: revokedBy,
        action: 'ACCESS_REVOKED',
        documentId,
        targetUserId: revoked.sharedWithUser.id,
        outcome: 'SUCCESS',
        metadata: {
          revokedPermission: revoked.permission,
        },
      });
    }

    return revoked;
  };

  if (auditService) {
    return auditService.runWithAuditTransaction(revokeWork);
  }
  return revokeWork(null, null);
}

module.exports = {
  shareDocument,
  listSharedWithUser,
  listDocumentPermissions,
  updateDocumentPermission,
  revokeDocumentPermission,
};
