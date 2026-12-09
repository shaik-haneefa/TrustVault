const bcrypt = require('bcrypt');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const BCRYPT_SALT_ROUNDS = 12;

/**
 * Registers a new user with normalized email, bcrypt-hashed password, and forced USER role.
 * Never trusts client-supplied role, isActive, or passwordHash fields.
 */
async function registerUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = User.findByEmail(normalizedEmail);
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  try {
    return User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'USER',
      isActive: true,
    });
  } catch (err) {
    if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }
    throw err;
  }
}

/**
 * Verifies user credentials using constant-time bcrypt comparison.
 * Returns generic failure message for unknown emails or wrong passwords to prevent enumeration.
 */
async function authenticateUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = User.findByEmail(normalizedEmail, { includePasswordHash: true });
  if (!user) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('This account has been deactivated.', 403, 'ACCOUNT_INACTIVE');
  }

  const { passwordHash: _omitted, ...safeUser } = user;
  return safeUser;
}

module.exports = {
  registerUser,
  authenticateUser,
  BCRYPT_SALT_ROUNDS,
};
