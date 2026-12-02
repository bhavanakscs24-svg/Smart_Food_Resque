const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AuditLog } = require('../models/AuditLog');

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

    const userData = { name, email, passwordHash, role };
    if (location) userData.location = location;
    if (role === 'ngo' && orgProfile) userData.orgProfile = orgProfile;
    if (role === 'volunteer' && volunteerProfile) userData.volunteerProfile = volunteerProfile;

    const user = await User.create(userData);

    await AuditLog.create({ actor: user._id, actorRole: role, action: 'user_registered', entityType: 'user', entityId: user._id, ipAddress: req.ip });

    const token = signToken(user._id);
    res.cookie('token', token, COOKIE_OPTIONS);

    res.status(201).json({ success: true, message: 'Registration successful', token, user: user.toSafeObject() });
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
    // Prevent changing verification status via this endpoint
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
