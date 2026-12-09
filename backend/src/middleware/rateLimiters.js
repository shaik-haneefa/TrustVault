const rateLimit = require('express-rate-limit');

function createLoginRateLimiter(maxAttempts = 10) {
  return rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many login attempts. Please try again later.',
      },
    },
  });
}

function createRegisterRateLimiter(maxAttempts = 20) {
  return rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many registration attempts. Please try again later.',
      },
    },
  });
}

module.exports = {
  createLoginRateLimiter,
  createRegisterRateLimiter,
};
