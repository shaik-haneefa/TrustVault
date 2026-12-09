const crypto = require('crypto');
const AppError = require('../utils/AppError');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

function ensureSessionCsrfToken(req) {
  if (!req.session) {
    throw new AppError('Session middleware is not initialized.', 500, 'SESSION_UNAVAILABLE');
  }
  if (!req.session.csrfToken) {
    req.session.csrfToken = generateCsrfToken();
  }
  return req.session.csrfToken;
}

function getCsrfTokenHandler(req, res) {
  const csrfToken = ensureSessionCsrfToken(req);
  res.status(200).json({
    success: true,
    data: { csrfToken },
  });
}

/**
 * Synchronizer Token Pattern CSRF middleware.
 * Validates X-CSRF-Token header against the token stored in the server-side session
 * using constant-time comparison.
 */
function requireCsrf(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const sessionToken = req.session && req.session.csrfToken;
  const headerToken = req.get('X-CSRF-Token');

  if (!sessionToken || !headerToken || typeof headerToken !== 'string') {
    return next(new AppError('Invalid or missing CSRF token.', 403, 'CSRF_INVALID'));
  }

  const expectedBuf = Buffer.from(sessionToken, 'utf8');
  const actualBuf = Buffer.from(headerToken, 'utf8');

  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return next(new AppError('Invalid or missing CSRF token.', 403, 'CSRF_INVALID'));
  }

  return next();
}

module.exports = {
  generateCsrfToken,
  ensureSessionCsrfToken,
  getCsrfTokenHandler,
  requireCsrf,
};
