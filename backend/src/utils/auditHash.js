const crypto = require('crypto');

const GENESIS_HASH = '0'.repeat(64);

const SENSITIVE_KEY_PATTERN = /(password|hash|secret|cookie|session|token|storagekey|credential|buffer)/i;

/**
 * Recursively strips sensitive keys so confidential data can never enter audit metadata.
 */
function sanitizeMetadata(input, depth = 0) {
  if (depth > 4 || input === null || input === undefined) {
    return {};
  }
  if (typeof input !== 'object' || Array.isArray(input) || input instanceof Date) {
    return {};
  }

  const clean = {};
  for (const key of Object.keys(input).sort()) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    const val = input[key];
    if (val === undefined || typeof val === 'function' || typeof val === 'symbol') {
      continue;
    }
    if (val === null || typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      clean[key] = typeof val === 'string' ? val.slice(0, 500) : val;
    } else if (val instanceof Date) {
      clean[key] = val.toISOString();
    } else if (Array.isArray(val)) {
      clean[key] = val.slice(0, 20).map((item) =>
        typeof item === 'object' && item !== null ? sanitizeMetadata(item, depth + 1) : item
      );
    } else if (typeof val === 'object') {
      if (typeof val.toHexString === 'function') {
        clean[key] = val.toString();
      } else {
        clean[key] = sanitizeMetadata(val, depth + 1);
      }
    }
  }
  return clean;
}

/**
 * Produces deterministic JSON-compatible structure with alphabetically sorted keys.
 * Prevents hash instability caused by differing object property insertion order.
 */
function canonicalizeValue(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object' && typeof value.toHexString === 'function') {
    return value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = canonicalizeValue(value[key]);
    }
    return sorted;
  }
  return value;
}

function buildCanonicalAuditPayload(record) {
  const normalized = canonicalizeValue({
    sequenceNumber: record.sequenceNumber,
    eventId: record.eventId,
    actorId: record.actorId ? record.actorId.toString() : null,
    action: record.action,
    documentId: record.documentId ? record.documentId.toString() : null,
    targetUserId: record.targetUserId ? record.targetUserId.toString() : null,
    outcome: record.outcome,
    timestamp:
      record.timestamp instanceof Date
        ? record.timestamp.toISOString()
        : new Date(record.timestamp).toISOString(),
    metadata: record.metadata || {},
    previousHash: record.previousHash,
  });

  return JSON.stringify(normalized);
}

/**
 * Computes HMAC-SHA256 over the deterministic canonical audit record payload.
 */
function computeAuditHash(record, integritySecret) {
  const payload = buildCanonicalAuditPayload(record);
  return crypto.createHmac('sha256', integritySecret).update(payload).digest('hex');
}

module.exports = {
  GENESIS_HASH,
  sanitizeMetadata,
  canonicalizeValue,
  buildCanonicalAuditPayload,
  computeAuditHash,
};
