const router = require('express').Router();
const analyticsController = require('../controllers/analyticsController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/overview', authenticate, authorize('admin'), analyticsController.getOverview);
router.get('/trends', authenticate, authorize('admin'), analyticsController.getDonationTrends);
router.get('/export/csv', authenticate, authorize('admin'), analyticsController.exportCsv);
router.get('/donor-insights', authenticate, authorize('donor'), analyticsController.getDonorInsights);

module.exports = router;
