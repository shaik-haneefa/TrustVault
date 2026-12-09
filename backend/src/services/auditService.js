const crypto = require('crypto');
const { getDatabase } = require('../config/db');
const { AuditLog, AUDIT_ACTIONS, AUDIT_OUTCOMES } = require('../models/AuditLog');
const { AuditChainState } = require('../models/AuditChainState');
const { GENESIS_HASH, sanitizeMetadata, computeAuditHash } = require('../utils/auditHash');
const AppError = require('../utils/AppError');

/**
 * Creates a serialized, tamper-evident audit logging service bound to the server's integrity secret.
 * Uses SQLite BEGIN IMMEDIATE transactions so hash-chain sequencing and protected mutations commit atomically.
 */
function createAuditService(integritySecret) {
  if (!integritySecret) {
    throw new Error('Audit integrity secret is required to initialize auditService.');
  }

  // In-process promise queue serializes writes cleanly across async callers
  let writeQueue = Promise.resolve();

  function enqueueWrite(taskFn) {
    const nextTask = writeQueue.then(taskFn, taskFn);
    writeQueue = nextTask.catch(() => {});
    return nextTask;
  }

  function appendAuditRecordSync({
    actorId = null,
    action,
    documentId = null,
    targetUserId = null,
    outcome,
    metadata = {},
  }) {
    if (!AUDIT_ACTIONS.includes(action)) {
      throw new AppError(`Invalid audit action: ${action}`, 400, 'INVALID_AUDIT_ACTION');
    }
    if (!AUDIT_OUTCOMES.includes(outcome)) {
      throw new AppError(`Invalid audit outcome: ${outcome}`, 400, 'INVALID_AUDIT_OUTCOME');
    }

    const head = AuditChainState.ensureGlobal(GENESIS_HASH);
    const previousSequence = head.last_sequence;
    const previousHash = head.last_hash;
    const sequenceNumber = previousSequence + 1;
    const eventId = crypto.randomUUID();
    const timestamp = new Date();
    const safeMetadata = sanitizeMetadata(metadata);

    const recordDraft = {
      eventId,
      sequenceNumber,
      actorId: actorId || null,
      action,
      documentId: documentId || null,
      targetUserId: targetUserId || null,
      outcome,
      timestamp,
      metadata: safeMetadata,
      previousHash,
    };

    const currentHash = computeAuditHash(recordDraft, integritySecret);

    const advanced = AuditChainState.advanceGlobal({
      previousSequence,
      nextSequence: sequenceNumber,
      nextHash: currentHash,
    });

    if (!advanced) {
      throw new AppError('Failed to advance audit chain state safely.', 500, 'AUDIT_PERSISTENCE_FAILED');
    }

    return AuditLog.create({ ...recordDraft, currentHash });
  }

  /**
   * Records a standalone audit event safely in sequence order inside a SQLite write transaction.
   */
  async function recordEvent(eventInput) {
    return enqueueWrite(() => {
      const db = getDatabase();
      const tx = db.transaction(() => appendAuditRecordSync(eventInput));
      return tx.immediate();
    });
  }

  /**
   * Executes a sensitive business mutation and its corresponding audit record atomically
   * inside a single SQLite BEGIN IMMEDIATE transaction.
   */
  async function runWithAuditTransaction(workFn) {
    return enqueueWrite(() => {
      const db = getDatabase();
      const tx = db.transaction(() => workFn(db, appendAuditRecordSync));
      return tx.immediate();
    });
  }

  /**
   * Queries scoped audit logs for an owner or system-wide admin.
   */
  async function queryAuditLogs({
    requesterId,
    requesterRole,
    documentId = null,
    ownedDocumentIds = [],
    action = '',
    from = '',
    to = '',
    search = '',
    page = 1,
    limit = 20,
  }) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const { logs, total } = AuditLog.queryScoped({
      requesterId,
      requesterRole,
      documentId,
      ownedDocumentIds,
      action,
      from,
      to,
      search,
      limit: safeLimit,
      offset,
      includeNullDocSelfOnly: true,
    });

    return {
      logs,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(Math.ceil(total / safeLimit), 1),
      },
    };
  }

  return {
    recordEvent,
    runWithAuditTransaction,
    queryAuditLogs,
    integritySecret,
  };
}

module.exports = { createAuditService };
