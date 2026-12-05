const VolunteerPayment = require('../models/VolunteerPayment');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const FoodDonation = require('../models/FoodDonation');
const PointsTransaction = require('../models/PointsTransaction');
const { VolunteerAchievement, Achievement } = require('../models/VolunteerRewards');
const User = require('../models/User');
const { AuditLog } = require('../models/AuditLog');
const notificationService = require('../services/notificationService');
const rewardsService = require('../services/rewardsService');

// ── Volunteer: get own earnings list ─────────────────────────────────────────
exports.getMyEarnings = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = { volunteerId: req.user._id };
    if (status) filter.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [payments, total] = await Promise.all([
      VolunteerPayment.find(filter)
        .populate({ path: 'assignmentId', select: 'distanceKm durationMinutes isUrgent pickupVerifiedAt deliveryVerifiedAt' })
        .populate({ path: 'donationId', select: 'title quantity quantityUnit category' })
        .sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      VolunteerPayment.countDocuments(filter),
    ]);

    // Summary
    const summary = await VolunteerPayment.aggregate([
      { $match: { volunteerId: req.user._id } },
      { $group: {
        _id: '$status',
        total: { $sum: '$totalAmount' },
        count: { $sum: 1 },
      }},
    ]);

    res.json({ success: true, payments, total, pages: Math.ceil(total / parseInt(limit)), summary });
  } catch (err) { next(err); }
};

// ── Volunteer: get estimated payment for an assignment before accepting ───────
exports.getEstimatedPayment = async (req, res, next) => {
  try {
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId)
      .populate('donationId');
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });

    const breakdown = await rewardsService.calculatePayment(assignment, assignment.donationId);
    res.json({ success: true, estimated: breakdown });
  } catch (err) { next(err); }
};

// ── Volunteer: request payout for an available earning ───────────────────────
exports.requestPayout = async (req, res, next) => {
  try {
    const { payoutMethod = 'upi', payoutHandle } = req.body;
    const payment = await VolunteerPayment.findById(req.params.paymentId);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment record not found' });
    if (payment.volunteerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    if (!['available', 'rejected'].includes(payment.status)) {
      return res.status(400).json({ success: false, message: `Cannot request payout — current status: ${payment.status}` });
    }
    if (payoutMethod !== 'cash' && !String(payoutHandle || '').trim()) {
      return res.status(400).json({ success: false, message: 'Please provide your UPI ID or masked bank reference' });
    }

    payment.status = 'payout_requested';
    payment.payoutRequestedAt = new Date();
    payment.payoutMethod = payoutMethod;
    payment.payoutDetails = String(payoutHandle || '').trim();
    payment.rejectionReason = undefined;
    payment.timeline.push({ status: 'payout_requested', actor: req.user._id, note: `Payout requested via ${payoutMethod}` });
    await payment.save();

    // Update volunteer payout handle on profile
    await User.findByIdAndUpdate(req.user._id, {
      'volunteerProfile.payoutMethod': payoutMethod,
      ...(payoutHandle ? { 'volunteerProfile.payoutHandle': String(payoutHandle).trim() } : {}),
    });

    await notificationService.create(req.user._id, 'payout_requested', 'Payout Request Submitted',
      `Your payout request of ₹${payment.totalAmount} has been submitted for admin review.`,
      'payment', payment._id);

    await AuditLog.create({ actor: req.user._id, actorRole: 'volunteer', action: 'payout_requested',
      entityType: 'payment', entityId: payment._id, meta: { payoutMethod, amount: payment.totalAmount } });

    res.json({ success: true, message: 'Payout request submitted', payment });
  } catch (err) { next(err); }
};

// ── Volunteer: get points history ─────────────────────────────────────────────
exports.getMyPoints = async (req, res, next) => {
  try {
    const { page = 1, limit = 30 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [transactions, total] = await Promise.all([
      PointsTransaction.find({ volunteerId: req.user._id })
        .populate('assignmentId', 'donationId')
        .sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      PointsTransaction.countDocuments({ volunteerId: req.user._id }),
    ]);
    const user = await User.findById(req.user._id).select('impactScore');
    res.json({ success: true, transactions, total, pages: Math.ceil(total / parseInt(limit)), totalPoints: user?.impactScore || 0 });
  } catch (err) { next(err); }
};

// ── Volunteer: get achievements ───────────────────────────────────────────────
exports.getMyAchievements = async (req, res, next) => {
  try {
    const earned = await VolunteerAchievement.find({ volunteerId: req.user._id })
      .populate('achievementId');
    const all = await Achievement.find({ isActive: true });
    const user = await User.findById(req.user._id).select('impactScore volunteerProfile');

    // Attach progress to each achievement
    const withProgress = await Promise.all(all.map(async (ach) => {
      const isEarned = earned.some(e => e.achievementId?._id?.toString() === ach._id.toString());
      let current = 0;
      switch (ach.condition.type) {
        case 'delivery_count': current = user?.volunteerProfile?.completedDeliveries || 0; break;
        case 'points_total':   current = user?.impactScore || 0; break;
        case 'on_time_count':  current = await PointsTransaction.countDocuments({ volunteerId: req.user._id, reason: 'on_time_bonus' }); break;
        case 'urgent_count':   current = await PointsTransaction.countDocuments({ volunteerId: req.user._id, reason: 'urgent_delivery_bonus' }); break;
      }
      return {
        ...ach.toObject(),
        isEarned,
        earnedAt: earned.find(e => e.achievementId?._id?.toString() === ach._id.toString())?.earnedAt,
        progress: { current, threshold: ach.condition.threshold, pct: Math.min(100, Math.round((current / ach.condition.threshold) * 100)) },
      };
    }));

    res.json({ success: true, achievements: withProgress });
  } catch (err) { next(err); }
};
