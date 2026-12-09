const session = require('express-session');

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Persistent Express session store backed directly by better-sqlite3's `sessions` table.
 * Replaces MemoryStore and MongoStore so sessions survive server restarts cleanly.
 */
class SqliteSessionStore extends session.Store {
  constructor(options = {}) {
    super(options);
    if (typeof options.getDb !== 'function') {
      throw new Error('SqliteSessionStore requires a getDb() provider function.');
    }
    this.getDb = options.getDb;
    this.ttlMs = Number(options.ttlMs) > 0 ? Number(options.ttlMs) : ONE_DAY_MS;
    this.cleanupTimer = null;

    const cleanupIntervalMs =
      options.cleanupIntervalMs === undefined ? 15 * 60 * 1000 : Number(options.cleanupIntervalMs);

    if (cleanupIntervalMs > 0) {
      this.cleanupTimer = setInterval(() => {
        this.clearExpiredSessions();
      }, cleanupIntervalMs);
      if (typeof this.cleanupTimer.unref === 'function') {
        this.cleanupTimer.unref();
      }
    }
  }

  getExpirationTimestamp(sess) {
    if (sess && sess.cookie) {
      if (sess.cookie.expires) {
        const exp = new Date(sess.cookie.expires).getTime();
        if (!Number.isNaN(exp)) return exp;
      }
      if (typeof sess.cookie.maxAge === 'number' && sess.cookie.maxAge > 0) {
        return Date.now() + sess.cookie.maxAge;
      }
    }
    return Date.now() + this.ttlMs;
  }

  clearExpiredSessions() {
    try {
      const db = this.getDb();
      db.prepare('DELETE FROM sessions WHERE expire <= ?').run(Date.now());
    } catch {
      // Ignore cleanup errors if DB is closing during shutdown
    }
  }

  stopCleanup() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  get(sid, callback) {
    try {
      const db = this.getDb();
      const row = db
        .prepare('SELECT sess FROM sessions WHERE sid = ? AND expire > ?')
        .get(sid, Date.now());
      if (!row || !row.sess) {
        return callback(null, null);
      }
      return callback(null, JSON.parse(row.sess));
    } catch (err) {
      return callback(err);
    }
  }

  set(sid, sess, callback = () => {}) {
    try {
      const db = this.getDb();
      const expire = this.getExpirationTimestamp(sess);
      const serialized = JSON.stringify(sess);
      db.prepare('INSERT OR REPLACE INTO sessions (sid, sess, expire) VALUES (?, ?, ?)').run(
        sid,
        serialized,
        expire
      );
      return callback(null);
    } catch (err) {
      return callback(err);
    }
  }

  destroy(sid, callback = () => {}) {
    try {
      const db = this.getDb();
      db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      return callback(null);
    } catch (err) {
      return callback(err);
    }
  }

  touch(sid, sess, callback = () => {}) {
    try {
      const db = this.getDb();
      const expire = this.getExpirationTimestamp(sess);
      db.prepare('UPDATE sessions SET expire = ? WHERE sid = ? AND expire > ?').run(
        expire,
        sid,
        Date.now()
      );
      return callback(null);
    } catch (err) {
      return callback(err);
    }
  }

  length(callback) {
    try {
      const db = this.getDb();
      const row = db
        .prepare('SELECT COUNT(*) AS count FROM sessions WHERE expire > ?')
        .get(Date.now());
      return callback(null, row ? row.count : 0);
    } catch (err) {
      return callback(err);
    }
  }

  clear(callback = () => {}) {
    try {
      const db = this.getDb();
      db.prepare('DELETE FROM sessions').run();
      return callback(null);
    } catch (err) {
      return callback(err);
    }
  }
}

module.exports = { SqliteSessionStore };
