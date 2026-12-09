const VolunteerPayment = require('../models/VolunteerPayment');
const PointsTransaction = require('../models/PointsTransaction');
const { PaymentConfig, Achievement } = require('../models/VolunteerRewards');
const User = require('../models/User');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const { AuditLog } = require('../models/AuditLog');
const notificationService = require('../services/notificationService');
const rewardsService = require('../services/rewardsService');
const { decryptSecret, maskPayoutHandle } = require('../utils/cryptoUtil');

// ── Volunteer verification ────────────────────────────────────────────────────
exports.getPendingVolunteers = async (req, res, next) => {
  try {
    const volunteers = await User.find({
      role: 'volunteer',
      'volunteerProfile.verificationStatus': 'pending',
    }).select('-passwordHash -emailVerifyToken -emailVerifyExpiry').sort({ createdAt: -1 });
    res.json({ success: true, volunteers });
  } catch (err) { next(err); }
};

exports.verifyVolunteer = async (req, res, next) => {
  try {
    const { decision, notes } = req.body; // decision: 'approved' | 'rejected'
    const user = await User.findById(req.params.userId);
    if (!user || user.role !== 'volunteer') {
      return res.status(404).json({ success: false, message: 'Volunteer not found' });
    }

    user.volunteerProfile.verificationStatus = decision;
    user.volunteerProfile.verificationNotes = notes;
    if (decision === 'approved') {
      user.volunteerProfile.verifiedAt = new Date();
      user.volunteerProfile.verifiedBy = req.user._id;
    }
    await user.save();

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin',
      action: `volunteer_verification_${decision}`, entityType: 'user', entityId: user._id, meta: { notes } });

    await notificationService.create(user._id, 'volunteer_verified',
      decision === 'approved' ? 'Account Verified!' : 'Verification Update',
      decision === 'approved'
        ? 'Your volunteer account has been verified. You can now accept delivery tasks.'
        : `Your verification was not approved. Reason: ${notes || 'No reason provided.'}`,
      'user', user._id);

    res.json({ success: true, message: `Volunteer ${decision}`, user: user.toSafeObject() });
  } catch (err) { next(err); }
};

// ── Payout management ─────────────────────────────────────────────────────────
exports.getPayouts = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [payments, total] = await Promise.all([
      VolunteerPayment.find(filter)
        .populate('volunteerId', 'name email volunteerProfile')
        .populate('ngoId', 'name email orgProfile')
        .populate('paidBy', 'name email role')
        .populate({ path: 'assignmentId', select: 'claimId', populate: { path: 'claimId', select: 'ngoId', populate: { path: 'ngoId', select: 'name email orgProfile' } } })
        .populate({ path: 'donationId', select: 'title' })
        .sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      VolunteerPayment.countDocuments(filter),
    ]);
    const sanitized = payments.map((p) => {
      const obj = p.toObject();
      // Admin only approves payouts and never needs raw UPI credentials
      obj.payoutDetails = maskPayoutHandle(decryptSecret(obj.payoutDetails));
      if (obj.volunteerId?.volunteerProfile?.payoutHandle) {
        obj.volunteerId.volunteerProfile.payoutHandle = maskPayoutHandle(decryptSecret(obj.volunteerId.volunteerProfile.payoutHandle));
      }
      return obj;
    });

    res.json({ success: true, payments: sanitized, total, pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.approvePayout = async (req, res, next) => {
  try {
    const payment = await VolunteerPayment.findById(req.params.paymentId)
      .populate('volunteerId', 'name email')
      .populate('donationId', 'title')
      .populate({ path: 'assignmentId', populate: { path: 'claimId', populate: { path: 'ngoId', select: 'name email' } } });
    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });
    if (!['payout_requested', 'on_hold'].includes(payment.status)) {
      return res.status(400).json({ success: false, message: `Cannot approve — status: ${payment.status}` });
    }

    const resolvedNgo = payment.ngoId || payment.assignmentId?.claimId?.ngoId?._id || payment.assignmentId?.claimId?.ngoId;
    const ngoName = payment.assignmentId?.claimId?.ngoId?.name || 'the NGO';
    if (resolvedNgo && !payment.ngoId) {
      payment.ngoId = resolvedNgo;
    }

    payment.status = 'approved';
    payment.approvedBy = req.user._id;
    payment.approvedAt = new Date();
    payment.holdReason = undefined;
    payment.timeline.push({ status: 'approved', actor: req.user._id, note: 'Approved by admin — awaiting NGO payment to volunteer' });
    await payment.save();

    await notificationService.create(payment.volunteerId._id, 'payout_approved', 'Payout Approved!',
      `Admin approved your payout of ₹${payment.totalAmount} for "${payment.donationId?.title || 'delivery'}". ${ngoName} will now complete the payment to you.`,
      'payment', payment._id);

    if (resolvedNgo) {
      // Never put raw UPI IDs inside plain-text emails; direct the NGO to their authenticated Volunteer Payouts page
      await notificationService.create(resolvedNgo, 'payout_approved', 'Action Needed: Pay Volunteer',
        `Admin approved ₹${payment.totalAmount} payout for volunteer ${payment.volunteerId?.name || 'Volunteer'} on "${payment.donationId?.title || 'delivery'}". Open Volunteer Payouts in your dashboard to access their secure UPI QR code and complete payment.`,
        'payment', payment._id);
    }

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'payout_approved',
      entityType: 'payment', entityId: payment._id });

    res.json({ success: true, message: 'Payout approved — NGO notified to pay volunteer', payment });
  } catch (err) { next(err); }
};

exports.rejectPayout = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const payment = await VolunteerPayment.findById(req.params.paymentId);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });
    if (!['payout_requested', 'approved', 'on_hold'].includes(payment.status)) {
      return res.status(400).json({ success: false, message: `Cannot reject — status: ${payment.status}` });
    }

    payment.status = 'rejected';
    payment.rejectedBy = req.user._id;
    payment.rejectedAt = new Date();
    payment.rejectionReason = reason;
    payment.timeline.push({ status: 'rejected', actor: req.user._id, note: reason });
    await payment.save();

    await notificationService.create(payment.volunteerId, 'payout_rejected', 'Payout Rejected',
      `Your payout of ₹${payment.totalAmount} was rejected. Reason: ${reason}`,
      'assignment', payment.assignmentId);

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'payout_rejected',
      entityType: 'payment', entityId: payment._id, meta: { reason } });

    res.json({ success: true, message: 'Payout rejected', payment });
  } catch (err) { next(err); }
};

exports.markPaid = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Admin only approves payouts. Payments to volunteers must be completed and marked paid by the NGO.',
  });
};

exports.holdPayout = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const payment = await VolunteerPayment.findById(req.params.paymentId);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });
    if (['paid', 'rejected'].includes(payment.status)) {
      return res.status(400).json({ success: false, message: `Cannot put on hold — status: ${payment.status}` });
    }

    payment.status = 'on_hold';
    payment.holdReason = reason;
    payment.timeline.push({ status: 'on_hold', actor: req.user._id, note: reason });
    await payment.save();

    await notificationService.create(payment.volunteerId, 'payment_on_hold', 'Payment On Hold',
      `Your payment of ₹${payment.totalAmount} is on hold. Reason: ${reason}`,
      'payment', payment._id);

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'payout_held',
      entityType: 'payment', entityId: payment._id, meta: { reason } });

    res.json({ success: true, message: 'Payment put on hold', payment });
  } catch (err) { next(err); }
};

// ── Payment config ────────────────────────────────────────────────────────────
exports.getPaymentConfig = async (req, res, next) => {
  try {
    const cfg = await rewardsService.getConfig();
    res.json({ success: true, config: cfg });
  } catch (err) { next(err); }
};

exports.updatePaymentConfig = async (req, res, next) => {
  try {
    const allowed = ['baseAmount', 'ratePerKm', 'ratePerHour', 'maxHandling', 'maxUrgencyBonus',
      'pointsDelivery', 'pointsOnTime', 'pointsAccurateQty', 'pointsSafeHandling', 'pointsUrgent'];
    const updates = { updatedBy: req.user._id };
    for (const k of allowed) {
      if (req.body[k] !== undefined && req.body[k] !== '') {
        const val = parseFloat(req.body[k]);
        if (Number.isNaN(val) || val < 0) {
          return res.status(400).json({ success: false, message: `${k} must be a non-negative number` });
        }
        updates[k] = val;
      }
    }

    const cfg = await PaymentConfig.findOneAndUpdate({ key: 'default' }, updates, { new: true, upsert: true });

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'payment_config_updated',
      entityType: 'config', entityId: cfg._id, meta: updates });

    res.json({ success: true, config: cfg });
  } catch (err) { next(err); }
};

// ── Manual points adjustment ──────────────────────────────────────────────────
exports.adjustPoints = async (req, res, next) => {
  try {
    const { points, reason, description } = req.body;
    const parsedPoints = parseInt(points, 10);
    if (Number.isNaN(parsedPoints) || parsedPoints === 0) {
      return res.status(400).json({ success: false, message: 'Points must be a non-zero integer' });
    }
    const volunteer = await User.findById(req.params.volunteerId);
    if (!volunteer || volunteer.role !== 'volunteer') {
      return res.status(404).json({ success: false, message: 'Volunteer not found' });
    }

    const tx = await rewardsService.awardPoints(
      volunteer._id, parsedPoints, 'admin_adjustment',
      description || reason, null, req.user._id
    );

    if (parsedPoints > 0) {
      await rewardsService.checkAndGrantAchievements(volunteer._id);
    }

    await notificationService.create(
      volunteer._id, 'points_awarded',
      `${parsedPoints > 0 ? '+' : ''}${parsedPoints} Impact Points Adjusted`,
      description || reason || 'Admin adjusted your impact points.',
      'user', volunteer._id
    );

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'points_adjusted',
      entityType: 'user', entityId: volunteer._id, meta: { points: parsedPoints, reason } });

    res.json({ success: true, message: `${parsedPoints > 0 ? '+' : ''}${parsedPoints} points applied`, transaction: tx });
  } catch (err) { next(err); }
};

// ── Achievement config ────────────────────────────────────────────────────────
exports.getAchievements = async (req, res, next) => {
  try {
    const achievements = await Achievement.find().sort({ 'condition.threshold': 1 });
    res.json({ success: true, achievements });
  } catch (err) { next(err); }
};

exports.updateAchievement = async (req, res, next) => {
  try {
    const allowed = ['title', 'description', 'icon', 'pointsReward', 'isActive', 'isCertificate', 'condition'];
    const updates = {};
    allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });

    const ach = await Achievement.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!ach) return res.status(404).json({ success: false, message: 'Achievement not found' });
    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'achievement_updated',
      entityType: 'achievement', entityId: ach._id, meta: updates });
    res.json({ success: true, achievement: ach });
  } catch (err) { next(err); }
};
