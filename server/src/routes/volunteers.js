const router = require('express').Router();
const { body } = require('express-validator');
const volunteerController = require('../controllers/volunteerController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.get('/tasks', authenticate, authorize('volunteer'), volunteerController.getAvailableTasks);
router.post('/tasks/accept', authenticate, authorize('volunteer'), [body('donationId').isMongoId()], validate, volunteerController.acceptTask);
router.get('/assignments', authenticate, authorize('volunteer', 'admin'), volunteerController.getMyAssignments);
router.get('/assignments/by-donation/:donationId', authenticate, authorize('donor'), volunteerController.getAssignmentByDonation);
router.get('/assignments/by-claim/:claimId', authenticate, authorize('ngo', 'admin'), volunteerController.getAssignmentByClaim);
router.get('/assignments/:assignmentId/qr', authenticate, volunteerController.getQRCode);
router.post('/assignments/:assignmentId/verify-pickup', authenticate, authorize('volunteer'), [body('token').notEmpty()], validate, volunteerController.verifyPickup);
router.post('/assignments/:assignmentId/donor-verify-pickup', authenticate, authorize('donor'), [body('token').notEmpty()], validate, volunteerController.donorVerifyPickup);
router.post('/assignments/:assignmentId/verify-delivery', authenticate, [body('code').notEmpty()], validate, volunteerController.verifyDelivery);
router.post('/assignments/:assignmentId/update-location', authenticate, authorize('volunteer'), [body('lat').isFloat(), body('lng').isFloat()], validate, volunteerController.updateLocation);
router.get('/assignments/:assignmentId/track', authenticate, volunteerController.trackAssignment);
router.post('/assignments/:assignmentId/pay-fee', authenticate, authorize('ngo'), [body('amount').isFloat({ min: 1 }), body('note').optional().isString()], validate, volunteerController.payFee);
router.post('/assignments/:assignmentId/proof', authenticate, authorize('volunteer'), volunteerController.submitProof);

module.exports = router;
