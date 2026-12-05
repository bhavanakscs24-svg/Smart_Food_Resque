const router = require('express').Router();
const { body } = require('express-validator');
const adminController = require('../controllers/adminController');
const payoutAdminController = require('../controllers/payoutAdminController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const adminOnly = [authenticate, authorize('admin')];

router.get('/users', ...adminOnly, adminController.getUsers);
router.patch('/users/:userId/toggle-status', ...adminOnly, adminController.toggleUserStatus);
router.get('/verifications/pending', ...adminOnly, adminController.getPendingVerifications);
router.patch('/verifications/:userId', ...adminOnly, [body('decision').isIn(['approved', 'rejected'])], validate, adminController.verifyOrganization);
router.patch('/donations/:donationId/flag', ...adminOnly, [body('reason').notEmpty()], validate, adminController.flagDonation);
router.get('/reports', ...adminOnly, adminController.getReports);
router.patch('/reports/:reportId/resolve', ...adminOnly, [body('status').isIn(['resolved', 'dismissed', 'under_review'])], validate, adminController.resolveReport);
router.get('/audit-logs', ...adminOnly, adminController.getAuditLogs);
router.get('/assignments/delayed', ...adminOnly, adminController.getDelayedAssignments);
router.patch('/assignments/:assignmentId/reassign', ...adminOnly, [body('volunteerId').isMongoId()], validate, adminController.reassignVolunteer);

// Volunteer verification
router.get('/volunteers/pending', ...adminOnly, payoutAdminController.getPendingVolunteers);
router.patch('/volunteers/:userId/verify', ...adminOnly, [body('decision').isIn(['approved', 'rejected'])], validate, payoutAdminController.verifyVolunteer);

// Payout management
router.get('/payouts', ...adminOnly, payoutAdminController.getPayouts);
router.patch('/payouts/:paymentId/approve', ...adminOnly, payoutAdminController.approvePayout);
router.patch('/payouts/:paymentId/reject', ...adminOnly, [body('reason').trim().notEmpty()], validate, payoutAdminController.rejectPayout);
router.patch('/payouts/:paymentId/mark-paid', ...adminOnly, [body('paymentRef').trim().notEmpty()], validate, payoutAdminController.markPaid);
router.patch('/payouts/:paymentId/hold', ...adminOnly, [body('reason').trim().notEmpty()], validate, payoutAdminController.holdPayout);

// Payment & points configuration
router.get('/payment-config', ...adminOnly, payoutAdminController.getPaymentConfig);
router.patch('/payment-config', ...adminOnly, payoutAdminController.updatePaymentConfig);

// Manual points adjustment & achievements management
router.post('/volunteers/:volunteerId/points', ...adminOnly, [
  body('points').isInt(),
  body('reason').trim().notEmpty(),
], validate, payoutAdminController.adjustPoints);
router.get('/achievements', ...adminOnly, payoutAdminController.getAchievements);
router.patch('/achievements/:id', ...adminOnly, payoutAdminController.updateAchievement);

module.exports = router;
