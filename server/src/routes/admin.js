const router = require('express').Router();
const { body } = require('express-validator');
const adminController = require('../controllers/adminController');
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

module.exports = router;
