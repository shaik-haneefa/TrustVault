const fs = require('fs');
const path = require('path');

const INITIAL_MIGRATION_NAME = '001_initial_sqlite_schema';

/**
 * Applies the TrustVault SQLite schema and records applied migrations idempotently
 * inside an atomic transaction.
 */
function runMigrations(db) {
  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const applyInitial = db.transaction(() => {
    db.exec(schemaSql);

    const existing = db
      .prepare('SELECT id FROM schema_migrations WHERE name = ?')
      .get(INITIAL_MIGRATION_NAME);

    if (!existing) {
      db.prepare('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)').run(
        INITIAL_MIGRATION_NAME,
        new Date().toISOString()
      );
    }
  });

  applyInitial.immediate();
}

module.exports = {
  runMigrations,
  INITIAL_MIGRATION_NAME,
};
