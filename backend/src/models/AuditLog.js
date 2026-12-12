const crypto = require('crypto');
const { getDatabase } = require('../config/db');

const AUDIT_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILURE',
  'LOGOUT',
  'DOCUMENT_UPLOAD',
  'DOCUMENT_VIEW',
  'DOCUMENT_DOWNLOAD',
  'DOCUMENT_UPDATE',
  'DOCUMENT_DELETE',
  'DOCUMENT_SHARE',
  'PERMISSION_UPDATED',
  'ACCESS_REVOKED',
  'UNAUTHORIZED_ACCESS_ATTEMPT',
  'UNAUTHORIZED_DOWNLOAD_ATTEMPT',
  'UNAUTHORIZED_EDIT_ATTEMPT',
  'UNAUTHORIZED_PERMISSION_CHANGE',
];

const AUDIT_OUTCOMES = ['SUCCESS', 'FAILURE', 'DENIED'];

function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function parseDetails(rawDetails) {
  if (!rawDetails) return {};
  if (typeof rawDetails === 'object') return rawDetails;
  try {
    return JSON.parse(rawDetails);
  } catch {
    return {};
  }
}

function toSafeAuditLog(row) {
  if (!row) return null;

  const actor = row.actor_id
    ? row.actor_email
      ? { id: row.actor_id, name: row.actor_name, email: row.actor_email }
      : { id: row.actor_id }
    : null;

  const targetUser = row.target_user_id
    ? row.target_email
      ? { id: row.target_user_id, name: row.target_name, email: row.target_email }
      : { id: row.target_user_id }
    : null;

  const document = row.document_id
    ? row.doc_title
      ? {
          id: row.document_id,
          title: row.doc_title,
          originalFilename: row.doc_original_name,
          status: row.doc_status,
        }
      : { id: row.document_id }
    : null;

  return {
    id: row.id,
    eventId: row.event_id,
    sequenceNumber: row.sequence_number,
    actor,
    action: row.action,
    document,
    targetUser,
    outcome: row.outcome,
    timestamp: row.created_at,
    metadata: parseDetails(row.details),
    previousHash: row.previous_hash,
    currentHash: row.current_hash,
  };
}

const JOINED_AUDIT_SELECT = `
  SELECT
    al.id,
    al.event_id,
    al.sequence_number,
    al.actor_id,
    al.document_id,
    al.target_user_id,
    al.action,
    al.outcome,
    al.details,
    al.previous_hash,
    al.current_hash,
    al.created_at,
    actor.name AS actor_name,
    actor.email AS actor_email,
    target.name AS target_name,
    target.email AS target_email,
    doc.title AS doc_title,
    doc.original_name AS doc_original_name,
    doc.status AS doc_status
  FROM audit_logs al
  LEFT JOIN users actor ON actor.id = al.actor_id
  LEFT JOIN users target ON target.id = al.target_user_id
  LEFT JOIN documents doc ON doc.id = al.document_id
`;

function rejectMutation() {
  throw new Error('AuditLog records are append-only and cannot be updated or deleted.');
}

const AuditLog = {
  create({
    eventId,
    sequenceNumber,
    actorId = null,
    action,
    documentId = null,
    targetUserId = null,
    outcome,
    timestamp,
    metadata = {},
    previousHash,
    currentHash,
  }) {
    if (!AUDIT_ACTIONS.includes(action)) {
      throw new Error('Unsupported audit action type.');
    }
    if (!AUDIT_OUTCOMES.includes(outcome)) {
      throw new Error('Unsupported audit outcome.');
    }

    const db = getDatabase();
    const id = crypto.randomUUID();
    const createdAt = timestamp instanceof Date ? timestamp.toISOString() : new Date(timestamp).toISOString();
    const serializedDetails = JSON.stringify(metadata || {});

    db.prepare(
      `INSERT INTO audit_logs (
         id, event_id, sequence_number, actor_id, document_id, target_user_id,
         action, outcome, details, previous_hash, current_hash, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      eventId,
      sequenceNumber,
      actorId || null,
      documentId || null,
      targetUserId || null,
      action,
      outcome,
      serializedDetails,
      previousHash,
      currentHash,
      createdAt
    );

    const row = db.prepare(`${JOINED_AUDIT_SELECT} WHERE al.id = ?`).get(id);
    return toSafeAuditLog(row);
  },

  findAllRawAsc() {
    const db = getDatabase();
    return db.prepare('SELECT * FROM audit_logs ORDER BY sequence_number ASC').all();
  },

  queryScoped({
    requesterId,
    requesterRole,
    documentId = null,
    ownedDocumentIds = [],
    action = '',
    actions = null,
    from = '',
    to = '',
    search = '',
    limit = 20,
    offset = 0,
    includeNullDocSelfOnly = false,
  }) {
    const db = getDatabase();
    const conditions = [];
    const params = [];

    if (documentId) {
      conditions.push('al.document_id = ?');
      params.push(documentId);
    } else if (requesterRole !== 'ADMIN') {
      if (ownedDocumentIds.length > 0) {
        const placeholders = ownedDocumentIds.map(() => '?').join(', ');
        if (includeNullDocSelfOnly) {
          conditions.push(
            `(al.document_id IN (${placeholders}) OR (al.actor_id = ? AND al.document_id IS NULL))`
          );
          params.push(...ownedDocumentIds, requesterId);
        } else {
          conditions.push(`(al.document_id IN (${placeholders}) OR al.actor_id = ?)`);
          params.push(...ownedDocumentIds, requesterId);
        }
      } else if (includeNullDocSelfOnly) {
        conditions.push('(al.actor_id = ? AND al.document_id IS NULL)');
        params.push(requesterId);
      } else {
        conditions.push('al.actor_id = ?');
        params.push(requesterId);
      }
    }

    if (Array.isArray(actions) && actions.length > 0) {
      const validActions = actions.filter((a) => AUDIT_ACTIONS.includes(a));
      if (validActions.length > 0) {
        const placeholders = validActions.map(() => '?').join(', ');
        conditions.push(`al.action IN (${placeholders})`);
        params.push(...validActions);
      }
    } else if (action && AUDIT_ACTIONS.includes(action)) {
      conditions.push('al.action = ?');
      params.push(action);
    }

    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) {
        conditions.push('al.created_at >= ?');
        params.push(fromDate.toISOString());
      }
    }

    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        conditions.push('al.created_at <= ?');
        params.push(toDate.toISOString());
      }
    }

    if (search && typeof search === 'string' && search.trim()) {
      const pattern = `%${escapeLikePattern(search.trim().slice(0, 80))}%`;
      conditions.push(
        "(al.event_id LIKE ? ESCAPE '\\' OR al.action LIKE ? ESCAPE '\\' OR al.outcome LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = db
      .prepare(
        `${JOINED_AUDIT_SELECT}
         ${whereClause}
         ORDER BY al.sequence_number DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM audit_logs al ${whereClause}`)
      .get(...params);

    return {
      logs: rows.map(toSafeAuditLog),
      total: countRow ? countRow.total : 0,
    };
  },

  findRecentSuccessDocAccesses(actorId, limit = 30) {
    const db = getDatabase();
    return db
      .prepare(
        `SELECT document_id, action, created_at
         FROM audit_logs
         WHERE actor_id = ?
           AND action IN ('DOCUMENT_VIEW', 'DOCUMENT_DOWNLOAD')
           AND outcome = 'SUCCESS'
           AND document_id IS NOT NULL
         ORDER BY sequence_number DESC
         LIMIT ?`
      )
      .all(actorId, limit);
  },

  // Application-level append-only enforcement: updating or deleting audit records is forbidden
  updateOne: rejectMutation,
  updateMany: rejectMutation,
  findOneAndUpdate: rejectMutation,
  deleteOne: rejectMutation,
  deleteMany: rejectMutation,
  findOneAndDelete: rejectMutation,
};

module.exports = {
  AuditLog,
  AUDIT_ACTIONS,
  AUDIT_OUTCOMES,
  toSafeAuditLog,
  parseDetails,
};
