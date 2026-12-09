const { getDatabaseStatus } = require('../config/db');

/**
 * GET /api/health
 * Reports application, server, and database status without exposing credentials or internals.
 */
function getHealthStatus(_req, res) {
  const dbStatus = getDatabaseStatus();
  const isDbConnected = dbStatus === 'connected';
  const httpStatus = isDbConnected ? 200 : 503;

  res.status(httpStatus).json({
    success: isDbConnected,
    data: {
      application: 'TrustVault API',
      status: isDbConnected ? 'healthy' : 'degraded',
      server: 'running',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
  });
}

module.exports = {
  getHealthStatus,
};
