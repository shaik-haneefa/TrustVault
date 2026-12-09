const express = require('express');
const { makeAuthController } = require('../controllers/authController');
const { registerValidation, loginValidation } = require('../validators/authValidators');
const { requireAuth, requireGuest } = require('../middleware/auth');
const { getCsrfTokenHandler } = require('../middleware/csrf');
const { createLoginRateLimiter, createRegisterRateLimiter } = require('../middleware/rateLimiters');

function createAuthRouter(config = {}, auditService = null) {
  const router = express.Router();
  const controller = makeAuthController(auditService);
  const loginLimiter = createLoginRateLimiter(config.loginRateLimitMax || 10);
  const registerLimiter = createRegisterRateLimiter(config.registerRateLimitMax || 20);

  router.get('/csrf-token', getCsrfTokenHandler);
  router.post('/register', registerLimiter, requireGuest, registerValidation, controller.register);
  router.post('/login', loginLimiter, requireGuest, loginValidation, controller.login);
  router.post('/logout', requireAuth, controller.logout);
  router.get('/me', requireAuth, controller.getMe);

  return router;
}

module.exports = { createAuthRouter };
