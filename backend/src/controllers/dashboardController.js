const { getDashboardSummary } = require('../services/dashboardService');

async function getDashboard(req, res, next) {
  try {
    const summary = await getDashboardSummary({
      userId: req.user.id,
      userRole: req.user.role,
    });

    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getDashboard };
