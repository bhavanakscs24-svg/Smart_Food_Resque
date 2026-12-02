const crypto = require('crypto');
const QRCode = require('qrcode');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const FoodDonation = require('../models/FoodDonation');
const DonationClaim = require('../models/DonationClaim');
const User = require('../models/User');
const notificationService = require('../services/notificationService');
const { AuditLog } = require('../models/AuditLog');

const generateToken = () => crypto.randomBytes(32).toString('hex');

exports.getAvailableTasks = async (req, res, next) => {
  try {
    const { lat, lng, radius = 20 } = req.query;
    const filter = { status: 'claimed' };

    // Find claimed donations needing volunteer
    let donations;
    if (lat && lng) {
      donations = await FoodDonation.find({
        ...filter,
        location: {
          $near: {
            $geometry: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
            $maxDistance: parseFloat(radius) * 1000,
          },
        },
      }).populate('donorId', 'name location').populate('claimedBy');
    } else {
      donations = await FoodDonation.find(filter).populate('donorId', 'name location').populate('claimedBy').limit(20);
    }

    // Exclude already assigned
    const assignedDonationIds = await VolunteerAssignment.distinct('donationId', { status: { $in: ['assigned', 'accepted', 'pickup_in_progress'] } });
    const available = donations.filter(d => !assignedDonationIds.map(id => id.toString()).includes(d._id.toString()));

    res.json({ success: true, tasks: available });
  } catch (err) { next(err); }
};

exports.acceptTask = async (req, res, next) => {
  try {
    const { donationId } = req.body;
    const donation = await FoodDonation.findById(donationId);
    if (!donation || donation.status !== 'claimed') {
      return res.status(400).json({ success: false, message: 'Task not available' });
    }

    const existing = await VolunteerAssignment.findOne({ donationId, status: { $in: ['assigned', 'accepted', 'pickup_in_progress'] } });
    if (existing) return res.status(409).json({ success: false, message: 'Task already assigned' });

    const claim = await DonationClaim.findById(donation.claimedBy);
    const pickupQrToken = generateToken();
    const deliveryCode = crypto.randomInt(100000, 999999).toString();

    const assignment = await VolunteerAssignment.create({
      donationId, claimId: claim?._id, volunteerId: req.user._id,
      pickupQrToken, pickupTokenExpiry: new Date(Date.now() + 24 * 60 * 60 * 1000),
      deliveryCode, deliveryCodeExpiry: new Date(Date.now() + 48 * 60 * 60 * 1000),
      timeline: [{ status: 'assigned', actor: req.user._id, note: 'Volunteer accepted task' }],
    });

    donation.status = 'volunteer_assigned';
    donation.assignedVolunteer = req.user._id;
    donation.timeline.push({ status: 'volunteer_assigned', actor: req.user._id, note: `Volunteer ${req.user.name} assigned` });
    await donation.save();

    await notificationService.create(donation.donorId, 'volunteer_assigned', 'Volunteer Assigned', `${req.user.name} will pick up your donation "${donation.title}"`, 'assignment', assignment._id);
    if (claim) await notificationService.create(claim.ngoId, 'volunteer_assigned', 'Volunteer Assigned', `A volunteer has been assigned for "${donation.title}"`, 'assignment', assignment._id);

    res.status(201).json({ success: true, assignment });
  } catch (err) { next(err); }
};

exports.getMyAssignments = async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = { volunteerId: req.user._id };
    if (status) filter.status = status;

    const assignments = await VolunteerAssignment.find(filter)
      .populate({ path: 'donationId', populate: { path: 'donorId', select: 'name location' } })
      .populate({ path: 'claimId', populate: { path: 'ngoId', select: 'name orgProfile location' } })
      .sort({ createdAt: -1 });

    res.json({ success: true, assignments });
  } catch (err) { next(err); }
};

exports.getAssignmentByDonation = async (req, res, next) => {
  try {
    const assignment = await VolunteerAssignment.findOne({ donationId: req.params.donationId })
      .populate('volunteerId', 'name')
      .sort({ createdAt: -1 });
    if (!assignment) return res.status(404).json({ success: false, message: 'No assignment found' });

    const donation = await FoodDonation.findById(req.params.donationId);
    if (!donation || donation.donorId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    res.json({ success: true, assignment });
  } catch (err) { next(err); }
};

exports.getQRCode = async (req, res, next) => {
  try {
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });

    const isVolunteer = assignment.volunteerId.toString() === req.user._id.toString();
    const isDonor = req.user.role === 'donor';
    if (!isVolunteer && !isDonor && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    if (new Date() > assignment.pickupTokenExpiry) {
      return res.status(400).json({ success: false, message: 'QR token has expired' });
    }

    // QR encodes only the token, not personal data
    const qrDataUrl = await QRCode.toDataURL(assignment.pickupQrToken, { errorCorrectionLevel: 'H', width: 300 });
    res.json({ success: true, qrCode: qrDataUrl, token: assignment.pickupQrToken, expiresAt: assignment.pickupTokenExpiry });
  } catch (err) { next(err); }
};

exports.verifyPickup = async (req, res, next) => {
  try {
    const { token } = req.body;
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });

    const isVolunteer = assignment.volunteerId.toString() === req.user._id.toString();
    if (!isVolunteer) return res.status(403).json({ success: false, message: 'Not authorized' });

    if (assignment.pickupVerifiedAt) return res.status(400).json({ success: false, message: 'Pickup already verified' });
    if (new Date() > assignment.pickupTokenExpiry) return res.status(400).json({ success: false, message: 'QR token expired' });

    if (assignment.failedVerificationAttempts >= 5) {
      return res.status(429).json({ success: false, message: 'Too many failed attempts. Contact admin.' });
    }

    if (assignment.pickupQrToken !== token) {
      assignment.failedVerificationAttempts += 1;
      await assignment.save();
      return res.status(400).json({ success: false, message: 'Invalid verification token' });
    }

    assignment.pickupVerifiedAt = new Date();
    assignment.status = 'picked_up';
    assignment.timeline.push({ status: 'picked_up', actor: req.user._id, note: 'Pickup verified via QR' });
    await assignment.save();

    const donation = await FoodDonation.findById(assignment.donationId);
    donation.status = 'picked_up';
    donation.timeline.push({ status: 'picked_up', actor: req.user._id, note: 'Picked up by volunteer' });
    await donation.save();

    await AuditLog.create({ actor: req.user._id, actorRole: 'volunteer', action: 'pickup_verified', entityType: 'assignment', entityId: assignment._id });
    await notificationService.create(donation.donorId, 'pickup_confirmed', 'Food Picked Up', `Your donation "${donation.title}" has been picked up.`, 'assignment', assignment._id);

    res.json({ success: true, message: 'Pickup verified', assignment });
  } catch (err) { next(err); }
};

// Donor scans the volunteer's QR code to confirm handover
exports.donorVerifyPickup = async (req, res, next) => {
  try {
    const { token } = req.body;
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId)
      .populate('donationId');
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });

    const isDonor = assignment.donationId.donorId.toString() === req.user._id.toString();
    if (!isDonor) return res.status(403).json({ success: false, message: 'Not authorized' });

    if (assignment.pickupVerifiedAt) return res.status(400).json({ success: false, message: 'Pickup already verified' });
    if (new Date() > assignment.pickupTokenExpiry) return res.status(400).json({ success: false, message: 'QR token expired. Ask volunteer to refresh.' });

    if (assignment.failedVerificationAttempts >= 5) {
      return res.status(429).json({ success: false, message: 'Too many failed attempts. Contact admin.' });
    }

    if (assignment.pickupQrToken !== token) {
      assignment.failedVerificationAttempts += 1;
      await assignment.save();
      return res.status(400).json({ success: false, message: 'Invalid token. Make sure the volunteer shows the correct QR.' });
    }

    assignment.pickupVerifiedAt = new Date();
    assignment.status = 'picked_up';
    assignment.timeline.push({ status: 'picked_up', actor: req.user._id, note: 'Pickup confirmed by donor via QR scan' });
    await assignment.save();

    const donation = assignment.donationId;
    donation.status = 'picked_up';
    donation.timeline.push({ status: 'picked_up', actor: req.user._id, note: 'Handed over to volunteer' });
    await donation.save();

    await AuditLog.create({ actor: req.user._id, actorRole: 'donor', action: 'pickup_verified', entityType: 'assignment', entityId: assignment._id });
    await notificationService.create(assignment.volunteerId, 'pickup_confirmed', 'Pickup Confirmed!', `Donor confirmed handover for "${donation.title}".`, 'assignment', assignment._id);

    res.json({ success: true, message: 'Pickup confirmed! Food handed over to volunteer.' });
  } catch (err) { next(err); }
};

exports.verifyDelivery = async (req, res, next) => {
  try {
    const { code } = req.body;
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });

    if (!assignment.pickupVerifiedAt) return res.status(400).json({ success: false, message: 'Pickup not yet verified' });
    if (assignment.deliveryVerifiedAt) return res.status(400).json({ success: false, message: 'Delivery already verified' });
    if (new Date() > assignment.deliveryCodeExpiry) return res.status(400).json({ success: false, message: 'Delivery code expired' });

    // Delivery code verified by NGO or volunteer
    const isVolunteer = assignment.volunteerId.toString() === req.user._id.toString();
    const claim = await DonationClaim.findById(assignment.claimId);
    const isNgo = claim && claim.ngoId.toString() === req.user._id.toString();

    if (!isVolunteer && !isNgo && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    if (assignment.deliveryCode !== code) {
      return res.status(400).json({ success: false, message: 'Invalid delivery code' });
    }

    assignment.deliveryVerifiedAt = new Date();
    assignment.status = 'completed';
    assignment.timeline.push({ status: 'completed', actor: req.user._id, note: 'Delivery confirmed' });
    await assignment.save();

    const donation = await FoodDonation.findById(assignment.donationId);
    donation.status = 'completed';
    donation.timeline.push({ status: 'completed', actor: req.user._id, note: 'Delivery confirmed' });
    await donation.save();

    // Update impact scores
    await User.findByIdAndUpdate(assignment.volunteerId, { $inc: { impactScore: 10 } });
    await User.findByIdAndUpdate(donation.donorId, { $inc: { impactScore: 15 } });

    await AuditLog.create({ actor: req.user._id, actorRole: req.user.role, action: 'delivery_verified', entityType: 'assignment', entityId: assignment._id });
    await notificationService.create(donation.donorId, 'delivery_confirmed', 'Delivery Confirmed!', `Your donation "${donation.title}" was successfully delivered.`, 'donation', donation._id);
    await notificationService.create(assignment.volunteerId, 'delivery_confirmed', 'Delivery Complete!', `You completed delivery for "${donation.title}". +10 impact points!`, 'assignment', assignment._id);

    res.json({ success: true, message: 'Delivery confirmed', assignment });
  } catch (err) { next(err); }
};
