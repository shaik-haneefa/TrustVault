const { Document } = require('../models/Document');
const { DocumentPermission } = require('../models/DocumentPermission');
const AppError = require('../utils/AppError');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PERMISSION_RANK = {
  VIEW: 1,
  DOWNLOAD: 2,
  EDIT: 3,
};

function validateId(paramName = 'id') {
  return (req, _res, next) => {
    const value = req.params[paramName];
    if (!value || !UUID_REGEX.test(value)) {
      return next(new AppError('Invalid identifier.', 400, 'INVALID_ID'));
    }
    return next();
  };
}

function makeDocumentAuthMiddleware(auditService = null) {
  function logDenied(req, action, documentId, metadata = {}) {
    if (!auditService) return Promise.resolve();
    return auditService
      .recordEvent({
        actorId: req.user ? req.user.id : null,
        action,
        documentId,
        outcome: 'DENIED',
        metadata,
      })
      .catch((err) => {
        console.error(`[audit] Failed to log ${action}:`, err.message);
      });
  }

  function requireDocumentOwner(deniedAction = 'UNAUTHORIZED_ACCESS_ATTEMPT', { allowDeleted = false } = {}) {
    return async (req, _res, next) => {
      try {
        const doc = allowDeleted
          ? Document.findById(req.params.id, { includeStorage: true })
          : Document.findActiveById(req.params.id, { includeStorage: true });

        if (!doc) {
          return next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        }

        if (doc.ownerId !== req.user.id) {
          if (doc.status !== 'ACTIVE') {
            return next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
          }
          await logDenied(req, deniedAction, doc.id, {
            method: req.method,
            reason: 'OWNER_REQUIRED',
          });
          return next(new AppError('Only the document owner can perform this action.', 403, 'ACCESS_DENIED'));
        }

        req.document = doc;
        req.documentAccess = {
          level: 'OWNER',
          canView: true,
          canDownload: true,
          canEdit: true,
          canManage: true,
          canDelete: true,
        };
        return next();
      } catch (err) {
        return next(err);
      }
    };
  }

  function requireDocumentOwnerOrAdmin(deniedAction = 'UNAUTHORIZED_PERMISSION_CHANGE') {
    return async (req, _res, next) => {
      try {
        const doc = Document.findActiveById(req.params.id, { includeStorage: true });
        if (!doc) {
          return next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        }

        const isOwner = doc.ownerId === req.user.id;
        const isAdmin = req.user.role === 'ADMIN';
        if (!isOwner && !isAdmin) {
          await logDenied(req, deniedAction, doc.id, {
            method: req.method,
            reason: 'OWNER_OR_ADMIN_REQUIRED',
          });
          return next(
            new AppError(
              'Only the document owner or an administrator can perform this action.',
              403,
              'ACCESS_DENIED'
            )
          );
        }

        req.document = doc;
        req.documentAccess = {
          level: isOwner ? 'OWNER' : 'ADMIN',
          canView: isOwner,
          canDownload: isOwner,
          canEdit: isOwner,
          canManage: true,
          canDelete: true,
        };
        return next();
      } catch (err) {
        return next(err);
      }
    };
  }

  function requireDocumentAccess(requiredLevel = 'VIEW') {
    return async (req, _res, next) => {
      try {
        const doc = Document.findActiveById(req.params.id, { includeStorage: true });
        if (!doc) {
          return next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
        }

        if (doc.ownerId === req.user.id) {
          req.document = doc;
          req.documentAccess = {
            level: 'OWNER',
            canView: true,
            canDownload: true,
            canEdit: true,
            canManage: true,
            canDelete: true,
          };
          return next();
        }

        const permissionRecord = DocumentPermission.findActive({
          documentId: doc.id,
          sharedWithUserId: req.user.id,
        });

        const requiredRank = PERMISSION_RANK[requiredLevel] || PERMISSION_RANK.VIEW;

        if (!permissionRecord) {
          const deniedAuditAction =
            requiredLevel === 'EDIT'
              ? 'UNAUTHORIZED_EDIT_ATTEMPT'
              : requiredLevel === 'DOWNLOAD'
                ? 'UNAUTHORIZED_DOWNLOAD_ATTEMPT'
                : 'UNAUTHORIZED_ACCESS_ATTEMPT';

          await logDenied(req, deniedAuditAction, doc.id, {
            requiredLevel,
            reason: 'NO_ACTIVE_PERMISSION',
          });
          return next(new AppError('You do not have permission to access this document.', 403, 'ACCESS_DENIED'));
        }

        const grantedRank = PERMISSION_RANK[permissionRecord.permission] || 0;

        if (grantedRank < requiredRank) {
          if (requiredLevel === 'EDIT') {
            await logDenied(req, 'UNAUTHORIZED_EDIT_ATTEMPT', doc.id, {
              currentPermission: permissionRecord.permission,
              requiredLevel,
              reason: 'EDIT_NOT_ALLOWED',
            });
            return next(
              new AppError(
                `Your current permission (${permissionRecord.permission}) does not allow updating this document.`,
                403,
                'EDIT_NOT_ALLOWED'
              )
            );
          }

          await logDenied(req, 'UNAUTHORIZED_DOWNLOAD_ATTEMPT', doc.id, {
            currentPermission: permissionRecord.permission,
            reason: 'DOWNLOAD_NOT_ALLOWED',
          });
          return next(
            new AppError(
              'Your current permission (VIEW) does not allow downloading this document.',
              403,
              'DOWNLOAD_NOT_ALLOWED'
            )
          );
        }

        req.document = doc;
        req.documentAccess = {
          level: permissionRecord.permission,
          canView: true,
          canDownload: grantedRank >= PERMISSION_RANK.DOWNLOAD,
          canEdit: grantedRank >= PERMISSION_RANK.EDIT,
          canManage: false,
          canDelete: false,
        };
        return next();
      } catch (err) {
        return next(err);
      }
    };
  }

  return {
    validateId,
    validateObjectId: validateId,
    requireDocumentOwner,
    requireDocumentOwnerOrAdmin,
    requireDocumentAccess,
  };
}

module.exports = {
  validateId,
  validateObjectId: validateId,
  makeDocumentAuthMiddleware,
  PERMISSION_RANK,
};
