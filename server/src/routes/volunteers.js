const router = require('express').Router();
const { body } = require('express-validator');
const volunteerController = require('../controllers/volunteerController');
const earningsController = require('../controllers/earningsController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');

router.get('/tasks', authenticate, authorize('volunteer'), volunteerController.getAvailableTasks);
router.post('/tasks/accept', authenticate, authorize('volunteer'), [body('donationId').isMongoId()], validate, volunteerController.acceptTask);
router.get('/assignments', authenticate, authorize('volunteer', 'admin'), volunteerController.getMyAssignments);
router.get('/assignments/by-donation/:donationId', authenticate, authorize('donor', 'ngo', 'volunteer', 'admin'), volunteerController.getAssignmentByDonation);
router.get('/assignments/by-claim/:claimId', authenticate, authorize('ngo', 'admin'), volunteerController.getAssignmentByClaim);
router.get('/assignments/:assignmentId/qr', authenticate, volunteerController.getQRCode);
router.post('/assignments/:assignmentId/verify-pickup', authenticate, authorize('volunteer'), [body('token').notEmpty()], validate, volunteerController.verifyPickup);
router.post('/assignments/:assignmentId/donor-verify-pickup', authenticate, authorize('donor'), [body('token').notEmpty()], validate, volunteerController.donorVerifyPickup);
router.post('/assignments/:assignmentId/verify-delivery', authenticate, [body('code').notEmpty()], validate, volunteerController.verifyDelivery);
router.post('/assignments/:assignmentId/update-location', authenticate, authorize('volunteer'), [body('lat').isFloat(), body('lng').isFloat()], validate, volunteerController.updateLocation);
router.get('/assignments/:assignmentId/track', authenticate, volunteerController.trackAssignment);
router.post('/assignments/:assignmentId/pay-fee', authenticate, authorize('ngo'), [body('amount').isFloat({ min: 1 }), body('note').optional().isString()], validate, volunteerController.payFee);
router.post('/assignments/:assignmentId/proof', authenticate, authorize('volunteer'), upload.single('proofPhoto'), volunteerController.submitProof);

// Volunteer earnings, payouts, points & achievements (platform-managed primary system)
router.get('/earnings', authenticate, authorize('volunteer'), earningsController.getMyEarnings);
router.get('/assignments/:assignmentId/estimated-payment', authenticate, authorize('volunteer', 'admin'), earningsController.getEstimatedPayment);
router.post('/earnings/:paymentId/request-payout', authenticate, authorize('volunteer'), [
  body('payoutMethod').optional().isIn(['upi', 'bank_transfer', 'cash']),
  body('payoutHandle').optional().isString().isLength({ max: 120 }),
], validate, earningsController.requestPayout);
router.patch('/earnings/:paymentId/payout-details', authenticate, authorize('volunteer'), [
  body('payoutMethod').optional().isIn(['upi', 'bank_transfer', 'cash']),
  body('payoutHandle').optional().isString().isLength({ max: 120 }),
], validate, earningsController.updatePayoutDetails);
router.get('/points', authenticate, authorize('volunteer'), earningsController.getMyPoints);
router.get('/achievements', authenticate, authorize('volunteer'), earningsController.getMyAchievements);

// NGO payout settlement (after admin approval, NGO pays the volunteer directly)
router.get('/ngo/payouts', authenticate, authorize('ngo'), earningsController.getNgoPayouts);
router.patch('/ngo/payouts/:paymentId/mark-paid', authenticate, authorize('ngo'), [
  body('paymentRef').trim().notEmpty(),
  body('payoutMethod').optional().isIn(['upi', 'bank_transfer', 'cash']),
], validate, earningsController.ngoMarkPaid);

module.exports = router;
