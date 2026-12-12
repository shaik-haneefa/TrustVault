const {
  createDocument,
  uploadDocumentVersion,
  listOwnedDocuments,
  listDocumentVersions,
  deleteOwnedDocument,
  listRecentlyAccessedDocuments,
} = require('../services/documentService');
const {
  shareDocument,
  listSharedWithUser,
  listDocumentPermissions,
  updateDocumentPermission,
  revokeDocumentPermission,
} = require('../services/sharingService');
const { createActiveStreamRegistry } = require('../utils/activeStreamRegistry');
const { DocumentVersion } = require('../models/DocumentVersion');
const User = require('../models/User');
const AppError = require('../utils/AppError');

function makeDocumentController(
  storageService,
  auditService = null,
  activeStreamRegistry = createActiveStreamRegistry()
) {
  async function uploadDocument(req, res, next) {
    try {
      const document = await createDocument({
        ownerId: req.user.id,
        title: req.body.title,
        description: req.body.description,
        file: req.file,
        storageService,
        auditService,
      });

      return res.status(201).json({
        success: true,
        data: { document },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function uploadDocumentVersionHandler(req, res, next) {
    try {
      const result = await uploadDocumentVersion({
        documentId: req.document.id,
        actorId: req.user.id,
        file: req.file,
        expectedVersion: req.body?.expectedVersion ?? null,
        storageService,
        auditService,
      });

      return res.status(201).json({
        success: true,
        data: {
          document: result.document,
          version: result.version,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listMyDocuments(req, res, next) {
    try {
      const documents = await listOwnedDocuments({
        ownerId: req.user.id,
        search: req.query.q || '',
        mimeType: req.query.mimeType || '',
      });

      return res.status(200).json({
        success: true,
        data: { documents },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listSharedDocuments(req, res, next) {
    try {
      const documents = await listSharedWithUser(req.user.id);
      return res.status(200).json({
        success: true,
        data: {
          documents,
          sharingImplemented: true,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listRecentDocuments(req, res, next) {
    try {
      const documents = await listRecentlyAccessedDocuments({ userId: req.user.id });
      return res.status(200).json({
        success: true,
        data: { documents },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function getDocumentDetails(req, res, next) {
    try {
      const owner = User.findPublicById(req.document.ownerId);
      return res.status(200).json({
        success: true,
        data: {
          document: req.document.toSafeObject(),
          access: req.documentAccess,
          owner: owner
            ? {
                id: owner.id,
                name: owner.name,
                email: owner.email,
              }
            : null,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listVersionsHandler(req, res, next) {
    try {
      const versions = await listDocumentVersions(req.document.id);
      return res.status(200).json({
        success: true,
        data: {
          currentVersion: req.document.currentVersion || 1,
          versions,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function streamDocument(req, res, next, disposition) {
    let stream = null;
    try {
      const doc = req.document;

      let targetStorageKey = doc.storageKey;
      let targetMimeType = doc.mimeType;
      let targetFilename = doc.originalFilename;
      let servedVersionNumber = doc.currentVersion || 1;

      if (req.query.version !== undefined && req.query.version !== '') {
        const rawVersion = String(req.query.version).trim();
        if (!/^[1-9]\d*$/.test(rawVersion)) {
          return next(new AppError('Invalid document version number.', 400, 'INVALID_VERSION'));
        }
        const versionNum = Number(rawVersion);
        const versionRecord = DocumentVersion.findByDocumentAndVersion(doc.id, versionNum, {
          includeStorage: true,
        });
        if (!versionRecord) {
          return next(new AppError('Requested document version was not found.', 404, 'VERSION_NOT_FOUND'));
        }
        targetStorageKey = versionRecord.storageKey;
        targetMimeType = versionRecord.mimeType;
        targetFilename = versionRecord.originalFilename;
        servedVersionNumber = versionRecord.versionNumber;
      }

      stream = await storageService.getObjectStream(targetStorageKey);

      if (auditService) {
        await auditService.recordEvent({
          actorId: req.user.id,
          action: disposition === 'attachment' ? 'DOCUMENT_DOWNLOAD' : 'DOCUMENT_VIEW',
          documentId: doc.id,
          outcome: 'SUCCESS',
          metadata: {
            title: doc.title,
            accessLevel: req.documentAccess ? req.documentAccess.level : 'OWNER',
            versionNumber: servedVersionNumber,
          },
        });
      }

      const contentType =
        targetMimeType === 'text/plain' ? 'text/plain; charset=utf-8' : targetMimeType;

      res.setHeader('Content-Type', contentType);
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="${targetFilename.replace(/[\r\n"]/g, '')}"`
      );
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (disposition === 'inline') {
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      }

      stream.on('error', (streamErr) => {
        if (!res.headersSent) {
          next(streamErr);
        } else {
          res.destroy(streamErr);
        }
      });

      activeStreamRegistry.register(doc.id, req.user.id, res, stream);
      return stream.pipe(res);
    } catch (err) {
      if (stream && typeof stream.destroy === 'function') {
        stream.destroy();
      }
      return next(err);
    }
  }

  function viewDocument(req, res, next) {
    return streamDocument(req, res, next, 'inline');
  }

  function downloadDocument(req, res, next) {
    return streamDocument(req, res, next, 'attachment');
  }

  async function deleteDocument(req, res, next) {
    try {
      const result = await deleteOwnedDocument({
        document: req.document,
        actorId: req.user.id,
        storageService,
        auditService,
      });

      return res.status(200).json({
        success: true,
        data: {
          message: result.message,
          alreadyDeleted: result.alreadyDeleted,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function shareDocumentHandler(req, res, next) {
    try {
      const permissionRecord = await shareDocument({
        document: req.document,
        ownerId: req.user.id,
        recipientEmail: req.body.email,
        permission: req.body.permission,
        auditService,
      });

      return res.status(201).json({
        success: true,
        data: { permission: permissionRecord },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listPermissionsHandler(req, res, next) {
    try {
      const { active, history } = await listDocumentPermissions(req.document.id);
      return res.status(200).json({
        success: true,
        data: {
          permissions: active,
          history,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function updatePermissionHandler(req, res, next) {
    try {
      const updated = await updateDocumentPermission({
        documentId: req.document.id,
        permissionId: req.params.permissionId,
        permission: req.body.permission,
        actorId: req.user.id,
        auditService,
      });

      return res.status(200).json({
        success: true,
        data: { permission: updated },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function revokePermissionHandler(req, res, next) {
    try {
      const revoked = await revokeDocumentPermission({
        documentId: req.document.id,
        permissionId: req.params.permissionId,
        revokedBy: req.user.id,
        auditService,
      });

      activeStreamRegistry.abortStreams(req.document.id, revoked.sharedWithUser.id);

      return res.status(200).json({
        success: true,
        data: {
          message: 'Access revoked immediately.',
          permission: revoked,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    uploadDocument,
    uploadDocumentVersionHandler,
    listMyDocuments,
    listSharedDocuments,
    listRecentDocuments,
    getDocumentDetails,
    listVersionsHandler,
    viewDocument,
    downloadDocument,
    deleteDocument,
    shareDocumentHandler,
    listPermissionsHandler,
    updatePermissionHandler,
    revokePermissionHandler,
  };
}

module.exports = { makeDocumentController };
