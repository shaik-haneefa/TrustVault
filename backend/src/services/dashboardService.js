const { Document } = require('../models/Document');
const { DocumentPermission } = require('../models/DocumentPermission');
const { AuditLog } = require('../models/AuditLog');
const { listSharedWithUser } = require('./sharingService');

const DOC_ACTIVITY_ACTIONS = [
  'DOCUMENT_UPLOAD',
  'DOCUMENT_VIEW',
  'DOCUMENT_DOWNLOAD',
  'DOCUMENT_UPDATE',
  'DOCUMENT_SHARE',
  'PERMISSION_UPDATED',
  'ACCESS_REVOKED',
  'DOCUMENT_DELETE',
];

const SECURITY_ACTIVITY_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILURE',
  'LOGOUT',
  'UNAUTHORIZED_ACCESS_ATTEMPT',
  'UNAUTHORIZED_DOWNLOAD_ATTEMPT',
  'UNAUTHORIZED_EDIT_ATTEMPT',
  'UNAUTHORIZED_PERMISSION_CHANGE',
];

async function getDashboardSummary({ userId, userRole }) {
  const ownedActiveIds = Document.findOwnedIds(userId, { activeOnly: true });
  const sharedWithMeDocs = await listSharedWithUser(userId);
  const activeSharedOut = DocumentPermission.listActiveSharedOutByOwner(userId);
  const ownedDocIdsAll = Document.findOwnedIds(userId, { activeOnly: false });

  const sharedByMeDocIds = new Set(activeSharedOut.map((p) => p.document_id));

  const { logs: recentDocumentActivity } = AuditLog.queryScoped({
    requesterId: userId,
    requesterRole: userRole,
    ownedDocumentIds: ownedDocIdsAll,
    actions: DOC_ACTIVITY_ACTIONS,
    limit: 5,
    offset: 0,
    includeNullDocSelfOnly: false,
  });

  const { logs: recentSecurityActivity } = AuditLog.queryScoped({
    requesterId: userId,
    requesterRole: userRole,
    ownedDocumentIds: ownedDocIdsAll,
    actions: SECURITY_ACTIVITY_ACTIONS,
    limit: 5,
    offset: 0,
    includeNullDocSelfOnly: true,
  });

  return {
    stats: {
      totalOwnedDocuments: ownedActiveIds.length,
      sharedWithMeCount: sharedWithMeDocs.length,
      sharedByMeCount: sharedByMeDocIds.size,
      activeSharesGranted: activeSharedOut.length,
    },
    recentDocumentActivity,
    recentSecurityActivity,
  };
}

module.exports = { getDashboardSummary };
