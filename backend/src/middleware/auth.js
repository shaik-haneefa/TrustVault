const User = require('../models/User');
const AppError = require('../utils/AppError');

/**
 * Verifies an active server-side session, loads the fresh user record from SQLite,
 * confirms the account is active, and attaches safe user metadata to req.user.
 */
async function requireAuth(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      return next(new AppError('Authentication required.', 401, 'AUTHENTICATION_REQUIRED'));
    }

    const user = User.findById(req.session.userId);
    if (!user) {
      req.session.destroy(() => {});
      res.clearCookie('trustvault.sid');
      return next(new AppError('Authentication required.', 401, 'AUTHENTICATION_REQUIRED'));
    }

    if (!user.isActive) {
      req.session.destroy(() => {});
      res.clearCookie('trustvault.sid');
      return next(new AppError('This account has been deactivated.', 403, 'ACCOUNT_INACTIVE'));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Ensures the caller does not already have an active authenticated session.
 */
async function requireGuest(req, _res, next) {
  try {
    if (req.session && req.session.userId) {
      const user = User.findById(req.session.userId);
      if (user && user.isActive) {
        return next(new AppError('You are already signed in.', 400, 'ALREADY_AUTHENTICATED'));
      }
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Restricts access to authenticated users with ADMIN role.
 * Must be placed after requireAuth.
 */
function requireAdmin(req, _res, next) {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401, 'AUTHENTICATION_REQUIRED'));
  }
  if (req.user.role !== 'ADMIN') {
    return next(new AppError('Administrator privileges required.', 403, 'ADMIN_REQUIRED'));
  }
  return next();
}

module.exports = {
  requireAuth,
  requireGuest,
  requireAdmin,
};
