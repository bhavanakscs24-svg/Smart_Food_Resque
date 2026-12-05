const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

const skipInTest = () => process.env.NODE_ENV === 'test';
const isProd = process.env.NODE_ENV === 'production';
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: isProd ? 10 : 100, skip: skipInTest, message: { success: false, message: 'Too many login attempts, try again later' } });
const registerLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: isProd ? 20 : 100, skip: skipInTest, message: { success: false, message: 'Too many registration attempts, try again later' } });
const resendLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: isProd ? 10 : 50, skip: skipInTest, message: { success: false, message: 'Too many verification requests, try again later' } });

const normalizeOpts = { gmail_remove_dots: false, gmail_remove_subaddress: false };

const registerRules = [
  body('name').trim().notEmpty().isLength({ max: 100 }),
  body('email').trim().isEmail().normalizeEmail(normalizeOpts),
  body('password').isLength({ min: 8 }).matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/),
  body('role').isIn(['donor', 'ngo', 'volunteer']),
];

const loginRules = [
  body('email').trim().isEmail().normalizeEmail(normalizeOpts),
  body('password').notEmpty(),
];

router.post('/register', registerLimiter, registerRules, validate, authController.register);
router.get('/verify-email', authController.verifyEmail);
router.post('/resend-verification', resendLimiter, [body('email').trim().isEmail().normalizeEmail(normalizeOpts)], validate, authController.resendVerification);
router.post('/login', loginLimiter, loginRules, validate, authController.login);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.getMe);
router.patch('/profile', authenticate, authController.updateProfile);
router.patch('/change-password', authenticate, [
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 8 }).matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must be at least 8 characters with uppercase, lowercase, and a number'),
], validate, authController.changePassword);

module.exports = router;
