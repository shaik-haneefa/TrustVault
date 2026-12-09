const {
  createDocument,
  listOwnedDocuments,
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
const User = require('../models/User');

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

  async function streamDocument(req, res, next, disposition) {
    let stream = null;
    try {
      const doc = req.document;
      stream = await storageService.getObjectStream(doc.storageKey);

      if (auditService) {
        await auditService.recordEvent({
          actorId: req.user.id,
          action: disposition === 'attachment' ? 'DOCUMENT_DOWNLOAD' : 'DOCUMENT_VIEW',
          documentId: doc.id,
          outcome: 'SUCCESS',
          metadata: {
            title: doc.title,
            accessLevel: req.documentAccess ? req.documentAccess.level : 'OWNER',
          },
        });
      }

      const contentType =
        doc.mimeType === 'text/plain' ? 'text/plain; charset=utf-8' : doc.mimeType;

      res.setHeader('Content-Type', contentType);
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="${doc.originalFilename.replace(/[\r\n"]/g, '')}"`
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
      await deleteOwnedDocument({
        document: req.document,
        actorId: req.user.id,
        storageService,
        auditService,
      });

      return res.status(200).json({
        success: true,
        data: { message: 'Document deleted successfully.' },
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
    listMyDocuments,
    listSharedDocuments,
    listRecentDocuments,
    getDocumentDetails,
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
