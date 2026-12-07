const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AuditLog } = require('../models/AuditLog');
const emailService = require('../services/emailService');

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  // Cross-domain frontend/backend deployments (e.g. Vercel + Render) require SameSite=None with Secure
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const pickFields = (source, allowedKeys) => {
  if (!source || typeof source !== 'object') return {};
  const result = {};
  allowedKeys.forEach((key) => {
    if (source[key] !== undefined) result[key] = source[key];
  });
  return result;
};

const LOCATION_FIELDS = ['type', 'coordinates', 'address', 'city', 'pincode'];
const ORG_PROFILE_WRITABLE = ['orgName', 'orgType', 'registrationNumber', 'contactPerson', 'phone', 'website'];
const VOLUNTEER_PROFILE_WRITABLE = ['phone', 'serviceArea', 'transportType', 'maxCapacityKg', 'availability', 'isAvailable', 'payoutMethod', 'payoutHandle'];

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role, location, orgProfile, volunteerProfile } = req.body;

    // Never allow self-registration as admin
    if (!['donor', 'ngo', 'volunteer'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role' });
    }

    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ success: false, message: 'Email already registered' });

    const passwordHash = await bcrypt.hash(password, 12);

    // Generate secure verification token
    const emailVerifyToken = crypto.randomBytes(32).toString('hex');
    const emailVerifyExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    const userData = {
      name, email, passwordHash, role,
      isEmailVerified: false,
      emailVerifyToken,
      emailVerifyExpiry,
    };
    if (location && typeof location === 'object') {
      userData.location = pickFields(location, LOCATION_FIELDS);
    }
    if (role === 'ngo') {
      userData.orgProfile = {
        ...pickFields(orgProfile, ORG_PROFILE_WRITABLE),
        verificationStatus: 'pending',
      };
    }
    if (role === 'volunteer') {
      userData.volunteerProfile = {
        ...pickFields(volunteerProfile, VOLUNTEER_PROFILE_WRITABLE),
        verificationStatus: 'pending',
      };
    }

    const user = await User.create(userData);

    await AuditLog.create({ actor: user._id, actorRole: role, action: 'user_registered', entityType: 'user', entityId: user._id, ipAddress: req.ip });

    // Send verification email (non-blocking — never fails the request)
    emailService.sendVerificationEmail(email, name, emailVerifyToken);

    res.status(201).json({
      success: true,
      message: 'Registration successful. Please check your email to verify your account before logging in.',
      user: user.toSafeObject(),
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyEmail = async (req, res, next) => {
  try {
    const rawToken = String(req.query.token || req.body?.token || '').trim();
    const rawEmail = String(req.query.email || req.body?.email || '').trim().toLowerCase();
    const rawCode = String(req.query.code || req.body?.code || '').trim().toUpperCase();

    let user = null;
    if (rawToken) {
      user = await User.findOne({ emailVerifyToken: rawToken });
    } else if (rawEmail && rawCode) {
      const candidate = await User.findOne({ email: { $in: buildEmailCandidates(rawEmail) } });
      if (candidate?.emailVerifyToken && candidate.emailVerifyToken.slice(0, 6).toUpperCase() === rawCode) {
        user = candidate;
      } else if (candidate?.isEmailVerified) {
        return res.json({ success: true, message: 'Your email is already verified! You can log in now.' });
      }
    } else {
      return res.status(400).json({ success: false, message: 'Verification token or email + code is required' });
    }

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired verification link. Please request a new link below or try signing in if you already verified.' });
    }

    // Idempotent: if already verified (e.g. email scanner / double-click / opened in two browsers), return success!
    if (user.isEmailVerified) {
      return res.json({ success: true, message: 'Your email is already verified! You can log in now.' });
    }

    if (user.emailVerifyExpiry && user.emailVerifyExpiry <= new Date()) {
      return res.status(400).json({ success: false, message: 'This verification link has expired. Please request a new verification email below.' });
    }

    user.isEmailVerified = true;
    await user.save();

    // Send welcome email (non-blocking)
    emailService.sendWelcomeEmail(user.email, user.name, user.role);

    res.json({ success: true, message: 'Email verified successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
};

const buildEmailCandidates = (email) => {
  const lower = String(email || '').trim().toLowerCase();
  const candidates = [lower];
  // Backward compatibility for accounts created earlier when Gmail dots were stripped
  const [local, domain] = lower.split('@');
  if (local && (domain === 'gmail.com' || domain === 'googlemail.com')) {
    const noDots = `${local.replace(/\./g, '')}@${domain}`;
    if (!candidates.includes(noDots)) candidates.push(noDots);
  }
  return candidates;
};

exports.resendVerification = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: { $in: buildEmailCandidates(email) } });

    // Always return success to prevent email enumeration
    if (!user || user.isEmailVerified || user.role === 'admin') {
      return res.json({ success: true, message: 'If that email exists and is unverified, a new link has been sent.' });
    }

    // Reuse existing unexpired token so clicking an earlier verification email still works
    const hasValidToken = user.emailVerifyToken && user.emailVerifyExpiry && user.emailVerifyExpiry > new Date();
    const emailVerifyToken = hasValidToken ? user.emailVerifyToken : crypto.randomBytes(32).toString('hex');
    user.emailVerifyToken = emailVerifyToken;
    user.emailVerifyExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    emailService.sendVerificationEmail(user.email, user.name, emailVerifyToken);

    res.json({ success: true, message: 'If that email exists and is unverified, a new link has been sent.' });
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: { $in: buildEmailCandidates(email) } });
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
  res.clearCookie('token', {
    httpOnly: COOKIE_OPTIONS.httpOnly,
    secure: COOKIE_OPTIONS.secure,
    sameSite: COOKIE_OPTIONS.sameSite,
  });
  res.json({ success: true, message: 'Logged out' });
};

exports.getMe = async (req, res) => {
  res.json({ success: true, user: req.user.toSafeObject() });
};

exports.updateProfile = async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.preferredLanguage !== undefined) updates.preferredLanguage = req.body.preferredLanguage;
    if (req.body.avatar !== undefined) updates.avatar = req.body.avatar;

    if (req.body.location && typeof req.body.location === 'object') {
      const existingLoc = req.user.location?.toObject ? req.user.location.toObject() : (req.user.location || {});
      updates.location = { ...existingLoc, ...pickFields(req.body.location, LOCATION_FIELDS) };
    }

    if (req.user.role === 'ngo' && req.body.orgProfile && typeof req.body.orgProfile === 'object') {
      const existingOrg = req.user.orgProfile?.toObject ? req.user.orgProfile.toObject() : (req.user.orgProfile || {});
      updates.orgProfile = { ...existingOrg, ...pickFields(req.body.orgProfile, ORG_PROFILE_WRITABLE) };
    }

    if (req.user.role === 'volunteer' && req.body.volunteerProfile && typeof req.body.volunteerProfile === 'object') {
      const existingVol = req.user.volunteerProfile?.toObject ? req.user.volunteerProfile.toObject() : (req.user.volunteerProfile || {});
      updates.volunteerProfile = { ...existingVol, ...pickFields(req.body.volunteerProfile, VOLUNTEER_PROFILE_WRITABLE) };
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updates,
      { new: true, runValidators: true }
    ).select('-passwordHash -emailVerifyToken -emailVerifyExpiry');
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
