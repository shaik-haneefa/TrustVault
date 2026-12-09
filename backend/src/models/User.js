const crypto = require('crypto');
const { getDatabase } = require('../config/db');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toSafeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

const User = {
  findById(id) {
    const db = getDatabase();
    const row = db
      .prepare(
        `SELECT id, name, email, role, is_active, created_at, updated_at
         FROM users
         WHERE id = ?`
      )
      .get(id);
    return toSafeUser(row);
  },

  findPublicById(id) {
    const db = getDatabase();
    return (
      db
        .prepare('SELECT id, name, email FROM users WHERE id = ?')
        .get(id) || null
    );
  },

  findByEmail(email, { includePasswordHash = false } = {}) {
    const db = getDatabase();
    const normalized = email.trim().toLowerCase();
    const columns = includePasswordHash
      ? 'id, name, email, password_hash, role, is_active, created_at, updated_at'
      : 'id, name, email, role, is_active, created_at, updated_at';

    const row = db.prepare(`SELECT ${columns} FROM users WHERE email = ?`).get(normalized);
    if (!row) return null;

    if (includePasswordHash) {
      return {
        ...toSafeUser(row),
        passwordHash: row.password_hash,
      };
    }
    return toSafeUser(row);
  },

  create({ name, email, passwordHash, role = 'USER', isActive = true }) {
    const db = getDatabase();
    const trimmedName = (name || '').trim();
    const normalizedEmail = (email || '').trim().toLowerCase();

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      throw new Error('Name must be between 2 and 80 characters.');
    }
    if (!EMAIL_REGEX.test(normalizedEmail) || normalizedEmail.length > 254) {
      throw new Error('Please provide a valid email address.');
    }
    if (!['USER', 'ADMIN'].includes(role)) {
      throw new Error('Invalid user role.');
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, trimmedName, normalizedEmail, passwordHash, role, isActive ? 1 : 0, now, now);

    return this.findById(id);
  },

  searchActive({ query, excludeUserId, limit = 10, offset = 0 }) {
    const db = getDatabase();
    const pattern = `%${escapeLikePattern(query)}%`;

    const users = db
      .prepare(
        `SELECT id, name, email
         FROM users
         WHERE id != ?
           AND is_active = 1
           AND (name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')
         ORDER BY name ASC
         LIMIT ? OFFSET ?`
      )
      .all(excludeUserId, pattern, pattern, limit, offset);

    const countRow = db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM users
         WHERE id != ?
           AND is_active = 1
           AND (name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')`
      )
      .get(excludeUserId, pattern, pattern);

    return {
      users,
      total: countRow ? countRow.total : 0,
    };
  },

  updateRoleById(id, role) {
    if (!['USER', 'ADMIN'].includes(role)) {
      throw new Error('Invalid user role.');
    }
    const db = getDatabase();
    const now = new Date().toISOString();
    const result = db
      .prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?')
      .run(role, now, id);
    return result.changes;
  },

  updateActiveById(id, isActive) {
    const db = getDatabase();
    const now = new Date().toISOString();
    const result = db
      .prepare('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?')
      .run(isActive ? 1 : 0, now, id);
    return result.changes;
  },
};

module.exports = User;
module.exports.toSafeUser = toSafeUser;
