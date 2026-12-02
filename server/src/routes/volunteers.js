const router = require('express').Router();
const { body } = require('express-validator');
const volunteerController = require('../controllers/volunteerController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.get('/tasks', authenticate, authorize('volunteer'), volunteerController.getAvailableTasks);
router.post('/tasks/accept', authenticate, authorize('volunteer'), [body('donationId').isMongoId()], validate, volunteerController.acceptTask);
router.get('/assignments', authenticate, authorize('volunteer', 'admin'), volunteerController.getMyAssignments);
router.get('/assignments/by-donation/:donationId', authenticate, authorize('donor'), volunteerController.getAssignmentByDonation);
router.get('/assignments/:assignmentId/qr', authenticate, volunteerController.getQRCode);
router.post('/assignments/:assignmentId/verify-pickup', authenticate, authorize('volunteer'), [body('token').notEmpty()], validate, volunteerController.verifyPickup);
router.post('/assignments/:assignmentId/donor-verify-pickup', authenticate, authorize('donor'), [body('token').notEmpty()], validate, volunteerController.donorVerifyPickup);
router.post('/assignments/:assignmentId/verify-delivery', authenticate, [body('code').notEmpty()], validate, volunteerController.verifyDelivery);

module.exports = router;
