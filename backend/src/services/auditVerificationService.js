const { AuditLog, parseDetails } = require('../models/AuditLog');
const { AuditChainState } = require('../models/AuditChainState');
const { GENESIS_HASH, computeAuditHash } = require('../utils/auditHash');

/**
 * Verifies the entire audit_logs hash chain from sequence #1 to the latest record.
 * Detects modified payloads, forged hashes, deleted middle/tail records, sequence gaps, and reordering.
 */
async function verifyAuditChain(integritySecret) {
  const verificationTimestamp = new Date().toISOString();
  const logs = AuditLog.findAllRawAsc();
  const chainState = AuditChainState.getGlobal();

  if (logs.length === 0) {
    if (chainState && chainState.last_sequence > 0) {
      return {
        verificationStatus: 'INVALID',
        verifiedRecords: 0,
        failedRecord: { sequenceNumber: 1, eventId: null },
        failureReason: `Audit records appear to have been deleted (chain state expects ${chainState.last_sequence} records, found 0).`,
        verificationTimestamp,
      };
    }

    return {
      verificationStatus: 'VALID',
      verifiedRecords: 0,
      failedRecord: null,
      failureReason: null,
      verificationTimestamp,
    };
  }

  for (let i = 0; i < logs.length; i += 1) {
    const entry = logs[i];
    const expectedSequence = i + 1;

    if (entry.sequence_number !== expectedSequence) {
      return {
        verificationStatus: 'INVALID',
        verifiedRecords: i,
        failedRecord: {
          eventId: entry.event_id,
          sequenceNumber: entry.sequence_number,
        },
        failureReason: `Sequence continuity broken at index ${i}: expected sequence #${expectedSequence}, found #${entry.sequence_number} (possible deletion or reordering).`,
        verificationTimestamp,
      };
    }

    const expectedPrevHash = i === 0 ? GENESIS_HASH : logs[i - 1].current_hash;
    if (entry.previous_hash !== expectedPrevHash) {
      return {
        verificationStatus: 'INVALID',
        verifiedRecords: i,
        failedRecord: {
          eventId: entry.event_id,
          sequenceNumber: entry.sequence_number,
        },
        failureReason: `Broken previousHash chain reference at sequence #${entry.sequence_number}.`,
        verificationTimestamp,
      };
    }

    const recalculatedHash = computeAuditHash(
      {
        sequenceNumber: entry.sequence_number,
        eventId: entry.event_id,
        actorId: entry.actor_id,
        action: entry.action,
        documentId: entry.document_id,
        targetUserId: entry.target_user_id,
        outcome: entry.outcome,
        timestamp: entry.created_at,
        metadata: parseDetails(entry.details),
        previousHash: entry.previous_hash,
      },
      integritySecret
    );

    if (recalculatedHash !== entry.current_hash) {
      return {
        verificationStatus: 'INVALID',
        verifiedRecords: i,
        failedRecord: {
          eventId: entry.event_id,
          sequenceNumber: entry.sequence_number,
        },
        failureReason: `Hash mismatch at sequence #${entry.sequence_number} (record data or currentHash was modified).`,
        verificationTimestamp,
      };
    }
  }

  if (chainState) {
    const lastEntry = logs[logs.length - 1];
    if (chainState.last_sequence !== logs.length || chainState.last_hash !== lastEntry.current_hash) {
      return {
        verificationStatus: 'INVALID',
        verifiedRecords: logs.length,
        failedRecord: {
          eventId: lastEntry.event_id,
          sequenceNumber: lastEntry.sequence_number,
        },
        failureReason: `Tail mismatch with chain state (expected sequence #${chainState.last_sequence}, found #${logs.length}).`,
        verificationTimestamp,
      };
    }
  }

  return {
    verificationStatus: 'VALID',
    verifiedRecords: logs.length,
    failedRecord: null,
    failureReason: null,
    verificationTimestamp,
  };
}

module.exports = { verifyAuditChain };
