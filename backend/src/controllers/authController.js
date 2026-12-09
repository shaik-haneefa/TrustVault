const { registerUser, authenticateUser } = require('../services/authService');
const { generateCsrfToken } = require('../middleware/csrf');
const AppError = require('../utils/AppError');

function makeAuthController(auditService) {
  async function register(req, res, next) {
    try {
      // Explicitly pick only allowed fields to prevent mass assignment
      const { name, email, password } = req.body;
      const user = await registerUser({ name, email, password });

      return res.status(201).json({
        success: true,
        data: { user },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function login(req, res, next) {
    try {
      const { email, password } = req.body;
      const user = await authenticateUser({ email, password });

      // Regenerate session ID on login to prevent session fixation attacks
      await new Promise((resolve, reject) => {
        req.session.regenerate((err) => {
          if (err) return reject(new AppError('Failed to initialize session.', 500, 'SESSION_ERROR'));
          return resolve();
        });
      });

      req.session.userId = user.id;
      req.session.role = user.role;
      // Issue a fresh CSRF token bound to the newly regenerated session
      const csrfToken = generateCsrfToken();
      req.session.csrfToken = csrfToken;

      await new Promise((resolve, reject) => {
        req.session.save((err) => {
          if (err) return reject(new AppError('Failed to persist session.', 500, 'SESSION_ERROR'));
          return resolve();
        });
      });

      if (auditService) {
        await auditService.recordEvent({
          actorId: user.id,
          action: 'LOGIN_SUCCESS',
          outcome: 'SUCCESS',
          metadata: { email: user.email },
        });
      }

      return res.status(200).json({
        success: true,
        data: {
          user,
          csrfToken,
        },
      });
    } catch (err) {
      if (
        auditService &&
        (err.code === 'INVALID_CREDENTIALS' || err.code === 'ACCOUNT_INACTIVE')
      ) {
        await auditService
          .recordEvent({
            actorId: null,
            action: 'LOGIN_FAILURE',
            outcome: 'FAILURE',
            metadata: {
              attemptedEmail: (req.body?.email || '').trim().toLowerCase(),
              reason: err.code,
            },
          })
          .catch((auditErr) => {
            console.error('[audit] Failed to record LOGIN_FAILURE:', auditErr.message);
          });
      }
      return next(err);
    }
  }

  async function logout(req, res, next) {
    try {
      const actorId = req.user ? req.user.id : null;

      if (!req.session) {
        res.clearCookie('trustvault.sid');
        if (auditService && actorId) {
          await auditService.recordEvent({
            actorId,
            action: 'LOGOUT',
            outcome: 'SUCCESS',
          });
        }
        return res.status(200).json({
          success: true,
          data: { message: 'Logged out successfully.' },
        });
      }

      await new Promise((resolve, reject) => {
        req.session.destroy((err) => {
          if (err) return reject(new AppError('Failed to destroy session.', 500, 'SESSION_ERROR'));
          return resolve();
        });
      });

      res.clearCookie('trustvault.sid', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      });

      if (auditService && actorId) {
        await auditService.recordEvent({
          actorId,
          action: 'LOGOUT',
          outcome: 'SUCCESS',
        });
      }

      return res.status(200).json({
        success: true,
        data: { message: 'Logged out successfully.' },
      });
    } catch (err) {
      return next(err);
    }
  }

  function getMe(req, res) {
    return res.status(200).json({
      success: true,
      data: { user: req.user },
    });
  }

  return {
    register,
    login,
    logout,
    getMe,
  };
}

module.exports = { makeAuthController };
