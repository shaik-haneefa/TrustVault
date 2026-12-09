const dotenv = require('dotenv');
const path = require('path');
const crypto = require('crypto');

// Load environment variables from backend/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const VALID_ENVS = ['development', 'test', 'production'];
let devFallbackSessionSecret = null;
let devFallbackAuditSecret = null;

function getDevFallbackSecret() {
  if (!devFallbackSessionSecret) {
    devFallbackSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return devFallbackSessionSecret;
}

function getDevFallbackAuditSecret() {
  if (!devFallbackAuditSecret) {
    devFallbackAuditSecret = crypto.randomBytes(32).toString('hex');
  }
  return devFallbackAuditSecret;
}

function isPlaceholder(value) {
  if (!value) return true;
  const trimmed = value.trim();
  return (
    trimmed.length === 0 ||
    trimmed.includes('<username>') ||
    trimmed.includes('<password>') ||
    trimmed.includes('<cluster>') ||
    trimmed.startsWith('replace_with_')
  );
}

function validateEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  if (!VALID_ENVS.includes(nodeEnv)) {
    throw new Error(`Invalid NODE_ENV "${nodeEnv}". Expected one of: ${VALID_ENVS.join(', ')}`);
  }

  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid PORT environment variable. Must be an integer between 1 and 65535.');
  }

  const missingOrPlaceholder = [];
  const requiredInProd = [
    'SESSION_SECRET',
    'AUDIT_INTEGRITY_SECRET',
    'FRONTEND_URL',
    'PRIVATE_STORAGE_PROVIDER',
    'PRIVATE_STORAGE_CREDENTIALS',
  ];

  for (const key of requiredInProd) {
    if (isPlaceholder(process.env[key])) {
      missingOrPlaceholder.push(key);
    }
  }

  if (nodeEnv === 'production' && missingOrPlaceholder.length > 0) {
    throw new Error(
      `Missing or placeholder required production environment variables: ${missingOrPlaceholder.join(', ')}`
    );
  }

  if (nodeEnv === 'development' && missingOrPlaceholder.length > 0) {
    console.warn(
      `[env] Warning: The following variables are unset or placeholders in .env: ${missingOrPlaceholder.join(', ')}`
    );
  }

  const rawFrontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  let frontendUrl;
  try {
    const parsedUrl = new URL(rawFrontendUrl);
    if (nodeEnv === 'production' && parsedUrl.protocol !== 'https:') {
      throw new Error('FRONTEND_URL must use https:// in production.');
    }
    frontendUrl = parsedUrl.origin;
  } catch (err) {
    throw new Error(
      err.message.includes('https://')
        ? err.message
        : 'Invalid FRONTEND_URL environment variable. Must be a valid URL.'
    );
  }

  const sessionSecret = isPlaceholder(process.env.SESSION_SECRET)
    ? getDevFallbackSecret()
    : process.env.SESSION_SECRET.trim();

  const auditIntegritySecret = isPlaceholder(process.env.AUDIT_INTEGRITY_SECRET)
    ? getDevFallbackAuditSecret()
    : process.env.AUDIT_INTEGRITY_SECRET.trim();

  if (nodeEnv === 'production' && sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters in production.');
  }
  if (nodeEnv === 'production' && auditIntegritySecret.length < 32) {
    throw new Error('AUDIT_INTEGRITY_SECRET must be at least 32 characters in production.');
  }
  if (nodeEnv === 'production' && sessionSecret === auditIntegritySecret) {
    throw new Error('SESSION_SECRET and AUDIT_INTEGRITY_SECRET must be separate secrets in production.');
  }

  const sqliteDbPath = (process.env.SQLITE_DB_PATH || './data/trustvault.sqlite').trim();
  if (nodeEnv === 'production' && sqliteDbPath === ':memory:') {
    throw new Error('In-memory SQLite (:memory:) cannot be used in production.');
  }

  return {
    port,
    nodeEnv,
    frontendUrl,
    sqliteDbPath,
    sessionSecret,
    auditIntegritySecret,
    sessionSecretConfigured: !isPlaceholder(process.env.SESSION_SECRET),
    storageProvider: process.env.PRIVATE_STORAGE_PROVIDER || 'r2',
    loginRateLimitMax: Number(process.env.LOGIN_RATE_LIMIT_MAX || 10),
  };
}

module.exports = { validateEnv };
