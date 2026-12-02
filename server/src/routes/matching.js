const router = require('express').Router();
const matchingService = require('../services/matchingService');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/for-ngo', authenticate, authorize('ngo', 'admin'), matchingService.getMatchesForNgo);
router.get('/for-donation/:donationId', authenticate, authorize('donor', 'admin'), matchingService.getMatchesForDonation);

module.exports = router;
