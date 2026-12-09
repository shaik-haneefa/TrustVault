const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAuth } = require('../middleware/auth');
const { searchRegisteredUsers } = require('../controllers/userController');

function createUserRouter(config = {}) {
  const router = express.Router();

  const searchLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: config.userSearchRateLimitMax || 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many user search requests. Please wait a moment.',
      },
    },
  });

  router.get('/search', requireAuth, searchLimiter, searchRegisteredUsers);

  return router;
}

module.exports = { createUserRouter };
