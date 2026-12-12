const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { runMigrations } = require('../db/migrate');

const BACKEND_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_SQLITE_REL_PATH = './data/trustvault.sqlite';

let dbInstance = null;
let currentDbPath = null;

function resolveSqlitePath(sqliteDbPath) {
  const raw = (sqliteDbPath || process.env.SQLITE_DB_PATH || DEFAULT_SQLITE_REL_PATH).trim();
  if (raw === ':memory:') {
    return ':memory:';
  }
  return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(BACKEND_ROOT, raw);
}

/**
 * Opens the SQLite database file, creates backend/data/ if needed,
 * enables WAL mode + foreign keys, and executes schema migrations.
 */
async function connectDatabase(sqliteDbPath) {
  try {
    const resolvedPath = resolveSqlitePath(sqliteDbPath);

    if (dbInstance && dbInstance.open && currentDbPath === resolvedPath) {
      return true;
    }

    if (dbInstance && dbInstance.open) {
      dbInstance.close();
    }

    if (resolvedPath !== ':memory:') {
      const dbDir = path.dirname(resolvedPath);
      fs.mkdirSync(dbDir, { recursive: true });
    }

    const db = new Database(resolvedPath);
    db.pragma('foreign_keys = ON');
    db.pragma('busy_timeout = 5000');
    if (resolvedPath !== ':memory:') {
      db.pragma('journal_mode = WAL');
      db.pragma('synchronous = NORMAL');
    }

    runMigrations(db);

    dbInstance = db;
    currentDbPath = resolvedPath;

    const displayPath =
      resolvedPath === ':memory:'
        ? ':memory:'
        : path.relative(BACKEND_ROOT, resolvedPath) || resolvedPath;
    console.log(`[db] Connected to SQLite (${displayPath}).`);
    return true;
  } catch (err) {
    console.error('[db] Initial SQLite connection failed:', err.message);
    dbInstance = null;
    currentDbPath = null;
    return false;
  }
}

function getDatabase() {
  if (!dbInstance || !dbInstance.open) {
    throw new Error('SQLite database is not connected. Call connectDatabase() first.');
  }
  return dbInstance;
}

function isDatabaseConnected() {
  if (!dbInstance || !dbInstance.open) {
    return false;
  }
  try {
    dbInstance.prepare('SELECT 1').get();
    return true;
  } catch {
    return false;
  }
}

function getDatabaseStatus() {
  return isDatabaseConnected() ? 'connected' : 'disconnected';
}

function closeDatabase() {
  if (dbInstance && dbInstance.open) {
    if (currentDbPath && currentDbPath !== ':memory:') {
      try {
        dbInstance.pragma('wal_checkpoint(TRUNCATE)');
      } catch {
        // Ignore checkpoint error if DB is already closing
      }
    }
    dbInstance.close();
  }
  dbInstance = null;
  currentDbPath = null;
}

function clearDatabaseTables() {
  const db = getDatabase();
  const clearTx = db.transaction(() => {
    db.prepare('DELETE FROM audit_logs').run();
    db.prepare('DELETE FROM audit_chain_state').run();
    db.prepare('DELETE FROM document_permissions').run();
    db.prepare('DELETE FROM document_versions').run();
    db.prepare('DELETE FROM documents').run();
    db.prepare('DELETE FROM sessions').run();
    db.prepare('DELETE FROM users').run();
  });
  clearTx.immediate();
}

module.exports = {
  connectDatabase,
  getDatabase,
  isDatabaseConnected,
  getDatabaseStatus,
  closeDatabase,
  clearDatabaseTables,
  resolveSqlitePath,
  DEFAULT_SQLITE_REL_PATH,
};
