const crypto = require('crypto');
const User = require('../models/User');
const FoodDonation = require('../models/FoodDonation');
const DonationClaim = require('../models/DonationClaim');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const { AuditLog, FeedbackReport } = require('../models/AuditLog');
const notificationService = require('../services/notificationService');

exports.getUsers = async (req, res, next) => {
  try {
    const { role, isActive, page = 1, limit = 20, search } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (search) filter.$or = [{ name: { $regex: search, $options: 'i' } }, { email: { $regex: search, $options: 'i' } }];

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [users, total] = await Promise.all([
      User.find(filter).select('-passwordHash -emailVerifyToken -emailVerifyExpiry').sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      User.countDocuments(filter),
    ]);
    res.json({ success: true, users, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.toggleUserStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.role === 'admin') return res.status(403).json({ success: false, message: 'Cannot deactivate admin' });

    user.isActive = !user.isActive;
    await user.save();

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: user.isActive ? 'user_activated' : 'user_deactivated', entityType: 'user', entityId: user._id });
    res.json({ success: true, message: `User ${user.isActive ? 'activated' : 'deactivated'}`, user: user.toSafeObject() });
  } catch (err) { next(err); }
};

exports.verifyOrganization = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { decision, notes } = req.body; // decision: 'approved' | 'rejected'

    const user = await User.findById(userId);
    if (!user || user.role !== 'ngo') return res.status(404).json({ success: false, message: 'NGO user not found' });

    user.orgProfile.verificationStatus = decision;
    user.orgProfile.verificationNotes = notes;
    if (decision === 'approved') user.orgProfile.verifiedAt = new Date();
    await user.save();

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: `org_verification_${decision}`, entityType: 'user', entityId: user._id, meta: { notes } });
    await notificationService.create(user._id, 'verification_decision', `Organization ${decision === 'approved' ? 'Verified' : 'Verification Rejected'}`, notes || `Your organization has been ${decision}.`, 'user', user._id);

    res.json({ success: true, message: `Organization ${decision}`, user: user.toSafeObject() });
  } catch (err) { next(err); }
};

exports.getPendingVerifications = async (req, res, next) => {
  try {
    const users = await User.find({ role: 'ngo', 'orgProfile.verificationStatus': 'pending' }).select('-passwordHash -emailVerifyToken -emailVerifyExpiry');
    res.json({ success: true, users });
  } catch (err) { next(err); }
};

exports.flagDonation = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const donation = await FoodDonation.findById(req.params.donationId);
    if (!donation) return res.status(404).json({ success: false, message: 'Donation not found' });

    donation.status = 'flagged';
    donation.safetyFlagged = true;
    donation.safetyFlagReason = reason;
    donation.timeline.push({ status: 'flagged', actor: req.user._id, note: reason });
    await donation.save();

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'donation_flagged', entityType: 'donation', entityId: donation._id, meta: { reason } });
    await notificationService.create(donation.donorId, 'safety_report', 'Donation Flagged', `Your donation "${donation.title}" has been flagged for review: ${reason}`, 'donation', donation._id);

    res.json({ success: true, donation });
  } catch (err) { next(err); }
};

exports.getReports = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [reports, total] = await Promise.all([
      FeedbackReport.find(filter).populate('reporterId', 'name email').sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      FeedbackReport.countDocuments(filter),
    ]);
    res.json({ success: true, reports, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.resolveReport = async (req, res, next) => {
  try {
    const { status, adminNotes } = req.body;
    const report = await FeedbackReport.findById(req.params.reportId);
    if (!report) return res.status(404).json({ success: false, message: 'Report not found' });

    report.status = status;
    report.adminNotes = adminNotes;
    report.resolvedBy = req.user._id;
    report.resolvedAt = new Date();
    await report.save();

    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'report_resolved', entityType: 'report', entityId: report._id });
    res.json({ success: true, report });
  } catch (err) { next(err); }
};

exports.getAuditLogs = async (req, res, next) => {
  try {
    const { page = 1, limit = 50, action, entityType } = req.query;
    const filter = {};
    if (action) filter.action = { $regex: action, $options: 'i' };
    if (entityType) filter.entityType = entityType;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [logs, total] = await Promise.all([
      AuditLog.find(filter).populate('actor', 'name email role').sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      AuditLog.countDocuments(filter),
    ]);
    res.json({ success: true, logs, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

// Get all delayed / reassignment-required assignments for admin dashboard
exports.getDelayedAssignments = async (req, res, next) => {
  try {
    const assignments = await VolunteerAssignment.find({
      status: { $in: ['delayed', 'reassignment_required'] },
    })
      .populate('volunteerId', 'name volunteerProfile location')
      .populate({ path: 'donationId', populate: { path: 'donorId', select: 'name' } })
      .populate({ path: 'claimId', populate: { path: 'ngoId', select: 'name location' } })
      .sort({ updatedAt: -1 });
    res.json({ success: true, assignments });
  } catch (err) { next(err); }
};

// Admin reassigns a delayed/stuck assignment to a different volunteer
exports.reassignVolunteer = async (req, res, next) => {
  try {
    const { volunteerId } = req.body;
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });
    if (!['delayed', 'reassignment_required'].includes(assignment.status)) {
      return res.status(400).json({ success: false, message: 'Can only reassign delayed or stuck assignments' });
    }

    const newVolunteer = await User.findById(volunteerId);
    if (!newVolunteer || newVolunteer.role !== 'volunteer' || !newVolunteer.isActive) {
      return res.status(400).json({ success: false, message: 'Invalid or inactive volunteer' });
    }
    if (newVolunteer.volunteerProfile?.verificationStatus !== 'approved') {
      return res.status(400).json({ success: false, message: 'Selected volunteer must be verified before assignment' });
    }

    const oldVolunteerId = assignment.volunteerId;
    assignment.volunteerId = volunteerId;
    assignment.status = 'assigned';
    assignment.pickupVerifiedAt = null;
    assignment.pickupQrToken = crypto.randomBytes(32).toString('hex');
    assignment.pickupTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
    assignment.failedVerificationAttempts = 0;
    assignment.volunteerLocation = null;
    assignment.locationUpdatedAt = null;
    assignment.timeline.push({ status: 'assigned', actor: req.user._id, note: `Reassigned to ${newVolunteer.name} by admin` });
    await assignment.save();

    const donation = await FoodDonation.findById(assignment.donationId);
    donation.assignedVolunteer = volunteerId;
    donation.status = 'volunteer_assigned';
    donation.timeline.push({ status: 'volunteer_assigned', actor: req.user._id, note: `Reassigned to ${newVolunteer.name}` });
    await donation.save();

    const claim = await DonationClaim.findById(assignment.claimId);

    await notificationService.create(oldVolunteerId, 'task_reassigned', 'Task Reassigned', `Your assignment for "${donation.title}" has been reassigned by admin.`, 'assignment', assignment._id);
    await notificationService.create(volunteerId, 'task_assigned', 'New Task Assigned', `${newVolunteer.name} will pick up "${donation.title}" (reassigned by admin).`, 'assignment', assignment._id);
    await notificationService.create(donation.donorId, 'volunteer_assigned', 'Volunteer Reassigned', `${newVolunteer.name} will pick up your donation "${donation.title}".`, 'donation', donation._id);
    if (claim?.ngoId) {
      await notificationService.create(claim.ngoId, 'volunteer_assigned', 'Volunteer Reassigned', `${newVolunteer.name} will pick up and deliver "${donation.title}".`, 'assignment', assignment._id);
    }
    await AuditLog.create({ actor: req.user._id, actorRole: 'admin', action: 'volunteer_reassigned', entityType: 'assignment', entityId: assignment._id, meta: { from: oldVolunteerId, to: volunteerId } });

    res.json({ success: true, message: `Reassigned to ${newVolunteer.name}`, assignment });
  } catch (err) { next(err); }
};
