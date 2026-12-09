const { searchUsers } = require('../services/userService');

async function searchRegisteredUsers(req, res, next) {
  try {
    const result = await searchUsers({
      query: req.query.q || '',
      currentUserId: req.user.id,
      page: req.query.page,
      limit: req.query.limit,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  searchRegisteredUsers,
};
