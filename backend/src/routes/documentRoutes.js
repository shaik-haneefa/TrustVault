const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { uploadSingleDocument } = require('../middleware/upload');
const {
  uploadDocumentValidation,
  shareDocumentValidation,
  updatePermissionValidation,
  uploadVersionValidation,
} = require('../validators/documentValidators');
const {
  validateId,
  makeDocumentAuthMiddleware,
} = require('../middleware/documentAuth');
const { makeDocumentController } = require('../controllers/documentController');
const { makeAuditController } = require('../controllers/auditController');

function createDocumentRouter(storageService, auditService = null) {
  const router = express.Router();
  const controller = makeDocumentController(storageService, auditService);
  const auditController = makeAuditController(auditService);
  const { requireDocumentOwner, requireDocumentOwnerOrAdmin, requireDocumentAccess } =
    makeDocumentAuthMiddleware(auditService);

  router.post(
    '/upload',
    requireAuth,
    uploadSingleDocument,
    uploadDocumentValidation,
    controller.uploadDocument
  );

  router.get('/', requireAuth, controller.listMyDocuments);
  router.get('/shared', requireAuth, controller.listSharedDocuments);
  router.get('/recent', requireAuth, controller.listRecentDocuments);

  router.get('/:id', requireAuth, validateId('id'), requireDocumentAccess('VIEW'), controller.getDocumentDetails);
  router.get('/:id/versions', requireAuth, validateId('id'), requireDocumentAccess('VIEW'), controller.listVersionsHandler);
  router.post(
    '/:id/versions',
    requireAuth,
    validateId('id'),
    requireDocumentAccess('EDIT'),
    uploadSingleDocument,
    uploadVersionValidation,
    controller.uploadDocumentVersionHandler
  );
  router.get('/:id/view', requireAuth, validateId('id'), requireDocumentAccess('VIEW'), controller.viewDocument);
  router.get('/:id/download', requireAuth, validateId('id'), requireDocumentAccess('DOWNLOAD'), controller.downloadDocument);
  router.get('/:id/audit', requireAuth, validateId('id'), auditController.getDocumentAuditLogs);
  router.delete(
    '/:id',
    requireAuth,
    validateId('id'),
    requireDocumentOwner('UNAUTHORIZED_ACCESS_ATTEMPT', { allowDeleted: true }),
    controller.deleteDocument
  );

  router.post(
    '/:id/share',
    requireAuth,
    validateId('id'),
    requireDocumentOwner('UNAUTHORIZED_PERMISSION_CHANGE'),
    shareDocumentValidation,
    controller.shareDocumentHandler
  );
  router.get(
    '/:id/permissions',
    requireAuth,
    validateId('id'),
    requireDocumentOwner('UNAUTHORIZED_PERMISSION_CHANGE'),
    controller.listPermissionsHandler
  );
  router.patch(
    '/:id/permissions/:permissionId',
    requireAuth,
    validateId('id'),
    validateId('permissionId'),
    requireDocumentOwner('UNAUTHORIZED_PERMISSION_CHANGE'),
    updatePermissionValidation,
    controller.updatePermissionHandler
  );
  router.delete(
    '/:id/permissions/:permissionId',
    requireAuth,
    validateId('id'),
    validateId('permissionId'),
    requireDocumentOwnerOrAdmin('UNAUTHORIZED_PERMISSION_CHANGE'),
    controller.revokePermissionHandler
  );

  return router;
}

module.exports = { createDocumentRouter };
