const { Document } = require('../models/Document');
const { verifyAuditChain } = require('../services/auditVerificationService');
const AppError = require('../utils/AppError');

function makeAuditController(auditService) {
  async function listAuditLogs(req, res, next) {
    try {
      let ownedDocumentIds = [];
      if (req.user.role !== 'ADMIN') {
        ownedDocumentIds = Document.findOwnedIds(req.user.id, { activeOnly: false });
      }

      const result = await auditService.queryAuditLogs({
        requesterId: req.user.id,
        requesterRole: req.user.role,
        ownedDocumentIds,
        action: req.query.action || '',
        from: req.query.from || '',
        to: req.query.to || '',
        search: req.query.q || '',
        page: req.query.page,
        limit: req.query.limit,
      });

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function verifyAuditLogs(_req, res, next) {
    try {
      const report = await verifyAuditChain(auditService.integritySecret);
      return res.status(200).json({
        success: true,
        data: report,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function getDocumentAuditLogs(req, res, next) {
    try {
      const doc = Document.findById(req.params.id);
      if (!doc) {
        return next(new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND'));
      }

      const isOwner = doc.ownerId === req.user.id;
      const isAdmin = req.user.role === 'ADMIN';
      if (!isOwner && !isAdmin) {
        await auditService
          .recordEvent({
            actorId: req.user.id,
            action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
            documentId: doc.id,
            outcome: 'DENIED',
            metadata: { method: 'GET', reason: 'AUDIT_OWNER_REQUIRED' },
          })
          .catch(() => {});
        return next(new AppError('Only the document owner can view document audit history.', 403, 'ACCESS_DENIED'));
      }

      const result = await auditService.queryAuditLogs({
        requesterId: req.user.id,
        requesterRole: req.user.role,
        documentId: doc.id,
        action: req.query.action || '',
        from: req.query.from || '',
        to: req.query.to || '',
        search: req.query.q || '',
        page: req.query.page,
        limit: req.query.limit,
      });

      return res.status(200).json({
        success: true,
        data: {
          ...result,
          documentTitle: doc.title,
        },
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    listAuditLogs,
    verifyAuditLogs,
    getDocumentAuditLogs,
  };
}

module.exports = { makeAuditController };
