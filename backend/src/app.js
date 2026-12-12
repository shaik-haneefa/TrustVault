const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { createSessionMiddleware } = require('./config/session');
const { createStorageService } = require('./services/storageService');
const { createAuditService } = require('./services/auditService');
const { requireCsrf } = require('./middleware/csrf');
const healthRoutes = require('./routes/healthRoutes');
const { createAuthRouter } = require('./routes/authRoutes');
const { createUserRouter } = require('./routes/userRoutes');
const { createDocumentRouter } = require('./routes/documentRoutes');
const { createAuditRouter } = require('./routes/auditRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const AppError = require('./utils/AppError');

/**
 * Builds and configures the Express application without starting the HTTP listener.
 * Keeping app creation separate from server.js makes automated Supertest testing clean.
 */
function createApp(config) {
  const app = express();

  if (config.nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }

  // Security headers
  app.use(helmet());

  // Strict CORS configuration allowing credentials only from the configured frontend origin
  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser tools (like curl/health probes) with no Origin header, or exact frontend match
        if (!origin || origin === config.frontendUrl) {
          return callback(null, true);
        }
        return callback(new AppError('Origin not allowed by CORS policy.', 403, 'CORS_FORBIDDEN'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    })
  );

  // HTTP request logging
  if (config.nodeEnv !== 'test') {
    app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  // Safe JSON body parsing limit
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  // Server-side session management (SQLite-backed via SqliteSessionStore)
  app.use(createSessionMiddleware(config));

  // CSRF protection for all state-changing API requests
  app.use('/api', requireCsrf);

  const storageService = config.storageService || createStorageService(config);
  const auditService =
    config.auditService ||
    createAuditService(
      config.auditIntegritySecret || 'dev_fallback_audit_integrity_secret_change_in_prod'
    );

  // API routes
  app.use('/api/health', healthRoutes);
  app.use('/api/auth', createAuthRouter(config, auditService));
  app.use('/api/users', createUserRouter(config));
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/documents', createDocumentRouter(storageService, auditService));
  app.use('/api/audit', createAuditRouter(auditService));

  // Centralized 404 & error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
