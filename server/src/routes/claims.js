const router = require('express').Router();
const { body } = require('express-validator');
const claimController = require('../controllers/claimController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.post('/', authenticate, authorize('ngo'), [
  body('donationId').isMongoId(),
  body('requestedQuantity').isFloat({ min: 0.1 }),
], validate, claimController.createClaim);

router.get('/my', authenticate, authorize('ngo'), claimController.myClaims);
router.get('/donation/:donationId', authenticate, claimController.getClaims);
router.patch('/:claimId/respond', authenticate, authorize('donor', 'admin'), [
  body('action').isIn(['approve', 'reject']),
], validate, claimController.respondToClaim);
router.patch('/:claimId/cancel', authenticate, authorize('ngo', 'admin'), claimController.cancelClaim);
router.patch('/:claimId/complete', authenticate, authorize('ngo', 'donor', 'admin'), claimController.completeDirectClaim);

module.exports = router;
