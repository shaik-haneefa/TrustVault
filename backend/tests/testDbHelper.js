const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const {
  connectDatabase,
  closeDatabase,
  clearDatabaseTables,
} = require('../src/config/db');

function createTempSqlitePath(suiteName) {
  return path.join(os.tmpdir(), `trustvault-${suiteName}-${process.pid}-${crypto.randomUUID()}.sqlite`);
}

async function setupTestDatabase(suiteName) {
  const dbPath = createTempSqlitePath(suiteName);
  const connected = await connectDatabase(dbPath);
  if (!connected) {
    throw new Error(`Failed to initialize test SQLite database at ${dbPath}`);
  }
  return dbPath;
}

function teardownTestDatabase(dbPath) {
  closeDatabase();
  if (!dbPath || dbPath === ':memory:') return;
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const target = `${dbPath}${suffix}`;
    try {
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    } catch {
      // Ignore transient Windows file-lock cleanup issues
    }
  }
}

module.exports = {
  setupTestDatabase,
  teardownTestDatabase,
  clearDatabaseTables,
};
