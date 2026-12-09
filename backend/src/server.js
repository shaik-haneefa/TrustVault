const { validateEnv } = require('./config/env');
const { connectDatabase, closeDatabase } = require('./config/db');
const { createApp } = require('./app');

async function startServer() {
  try {
    const config = validateEnv();
    const dbConnected = await connectDatabase(config.sqliteDbPath);

    if (!dbConnected) {
      throw new Error('Startup aborted: failed to initialize SQLite database.');
    }

    const app = createApp(config);
    const server = app.listen(config.port, () => {
      console.log(`[server] TrustVault backend running in ${config.nodeEnv} mode on port ${config.port}`);
    });

    const shutdown = (signal) => {
      console.log(`[server] Received ${signal}. Closing server gracefully...`);
      server.close(() => {
        closeDatabase();
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error('[startup] Fatal configuration error:', err.message);
    process.exit(1);
  }
}

startServer();
