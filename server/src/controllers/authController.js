const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AuditLog } = require('../models/AuditLog');
const emailService = require('../services/emailService');

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role, location, orgProfile, volunteerProfile } = req.body;

    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ success: false, message: 'Email already registered' });

    const passwordHash = await bcrypt.hash(password, 12);

    // Generate secure verification token (non-admin only)
    const emailVerifyToken = crypto.randomBytes(32).toString('hex');
    const emailVerifyExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    const userData = {
      name, email, passwordHash, role,
      // Admin accounts skip email verification; non-admin start unverified
      isEmailVerified: role === 'admin',
      emailVerifyToken: role === 'admin' ? undefined : emailVerifyToken,
      emailVerifyExpiry: role === 'admin' ? undefined : emailVerifyExpiry,
    };
    if (location) userData.location = location;
    if (role === 'ngo' && orgProfile) userData.orgProfile = orgProfile;
    if (role === 'volunteer' && volunteerProfile) userData.volunteerProfile = volunteerProfile;

    const user = await User.create(userData);

    await AuditLog.create({ actor: user._id, actorRole: role, action: 'user_registered', entityType: 'user', entityId: user._id, ipAddress: req.ip });

    // Send verification email (non-blocking — never fails the request)
    if (role !== 'admin') {
      emailService.sendVerificationEmail(email, name, emailVerifyToken);
    }

    res.status(201).json({
      success: true,
      message: role === 'admin'
        ? 'Registration successful'
        : 'Registration successful. Please check your email to verify your account before logging in.',
      user: user.toSafeObject(),
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ success: false, message: 'Verification token is required' });

    const user = await User.findOne({
      emailVerifyToken: token,
      emailVerifyExpiry: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired verification link. Please register again or request a new link.' });
    }

    user.isEmailVerified = true;
    user.emailVerifyToken = undefined;
    user.emailVerifyExpiry = undefined;
    await user.save();

    // Send welcome email (non-blocking)
    emailService.sendWelcomeEmail(user.email, user.name, user.role);

    res.json({ success: true, message: 'Email verified successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
};

exports.resendVerification = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    // Always return success to prevent email enumeration
    if (!user || user.isEmailVerified || user.role === 'admin') {
      return res.json({ success: true, message: 'If that email exists and is unverified, a new link has been sent.' });
    }

    const emailVerifyToken = crypto.randomBytes(32).toString('hex');
    user.emailVerifyToken = emailVerifyToken;
    user.emailVerifyExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    emailService.sendVerificationEmail(email, user.name, emailVerifyToken);

    res.json({ success: true, message: 'If that email exists and is unverified, a new link has been sent.' });
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user || !user.isActive) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const valid = await user.comparePassword(password);
    if (!valid) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    // Admin bypasses email verification entirely
    if (user.role !== 'admin' && !user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email before logging in. Check your inbox or request a new verification link.',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }

    user.lastLogin = new Date();
    await user.save();

    await AuditLog.create({ actor: user._id, actorRole: user.role, action: 'user_login', entityType: 'user', entityId: user._id, ipAddress: req.ip });

    const token = signToken(user._id);
    res.cookie('token', token, COOKIE_OPTIONS);

    res.json({ success: true, message: 'Login successful', token, user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
};

exports.logout = (req, res) => {
  res.clearCookie('token', { httpOnly: true, sameSite: 'lax' });
  res.json({ success: true, message: 'Logged out' });
};

exports.getMe = async (req, res) => {
  res.json({ success: true, user: req.user.toSafeObject() });
};

exports.updateProfile = async (req, res, next) => {
  try {
    const allowed = ['name', 'location', 'volunteerProfile', 'orgProfile', 'preferredLanguage', 'avatar'];
    const updates = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
    if (updates.orgProfile) delete updates.orgProfile.verificationStatus;

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true }).select('-passwordHash');
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);

    const valid = await user.comparePassword(currentPassword);
    if (!valid) return res.status(400).json({ success: false, message: 'Current password is incorrect' });

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    res.json({ success: true, message: 'Password updated' });
  } catch (err) {
    next(err);
  }
};
