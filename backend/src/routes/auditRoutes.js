const express = require('express');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { makeAuditController } = require('../controllers/auditController');

function createAuditRouter(auditService) {
  const router = express.Router();
  const controller = makeAuditController(auditService);

  router.get('/', requireAuth, controller.listAuditLogs);
  router.get('/verify', requireAuth, requireAdmin, controller.verifyAuditLogs);

  return router;
}

module.exports = { createAuditRouter };
