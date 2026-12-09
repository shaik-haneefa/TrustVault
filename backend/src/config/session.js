const session = require('express-session');
const { getDatabase, isDatabaseConnected } = require('./db');
const { SqliteSessionStore } = require('./sqliteSessionStore');

const SESSION_TTL_SECONDS = 24 * 60 * 60; // 24 hours

function createSessionMiddleware(config) {
  const isProd = config.nodeEnv === 'production';
  const isDbConnected = isDatabaseConnected();

  if (!isDbConnected) {
    throw new Error(
      isProd
        ? 'Cannot start in production without a connected SQLite session store.'
        : 'Cannot initialize SQLite session middleware before connectDatabase() succeeds.'
    );
  }

  const store = new SqliteSessionStore({
    getDb: getDatabase,
    ttlMs: SESSION_TTL_SECONDS * 1000,
    cleanupIntervalMs: config.nodeEnv === 'test' ? 0 : 15 * 60 * 1000,
  });

  return session({
    name: 'trustvault.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    proxy: isProd,
    store,
    cookie: {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      maxAge: SESSION_TTL_SECONDS * 1000,
    },
  });
}

module.exports = {
  createSessionMiddleware,
  SESSION_TTL_SECONDS,
};
