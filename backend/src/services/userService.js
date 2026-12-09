const User = require('../models/User');

/**
 * Searches active registered users by name or email, excluding the current user.
 * Enforces minimum query length and strict pagination caps to limit user enumeration.
 */
async function searchUsers({ query, currentUserId, page = 1, limit = 10 }) {
  const trimmed = (query || '').trim();
  if (trimmed.length < 2) {
    return {
      users: [],
      pagination: { page: 1, limit: 10, total: 0 },
    };
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 10);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const { users, total } = User.searchActive({
    query: trimmed.slice(0, 80),
    excludeUserId: currentUserId,
    limit: safeLimit,
    offset,
  });

  return {
    users,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
    },
  };
}

module.exports = {
  searchUsers,
};
