const crypto = require('crypto');
const QRCode = require('qrcode');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const FoodDonation = require('../models/FoodDonation');
const DonationClaim = require('../models/DonationClaim');
const User = require('../models/User');
const VolunteerPayment = require('../models/VolunteerPayment');
const notificationService = require('../services/notificationService');
const rewardsService = require('../services/rewardsService');
const { haversineKm } = require('../services/matchingService');
const { AuditLog } = require('../models/AuditLog');

const generateToken = () => crypto.randomBytes(32).toString('hex');

exports.getAvailableTasks = async (req, res, next) => {
  try {
    const { lat, lng, radius = 20 } = req.query;

    // Only show donor-approved claims that require a volunteer and are not expired
    const volunteerClaims = await DonationClaim.find({
      needsVolunteer: true,
      status: 'approved',
    }).distinct('donationId');

    const filter = {
      status: 'claimed',
      availableUntil: { $gt: new Date() },
      _id: { $in: volunteerClaims },
    };

    let donations;
    if (lat && lng) {
      const radiusRad = parseFloat(radius) / 6371;
      donations = await FoodDonation.find({
        ...filter,
        location: { $geoWithin: { $centerSphere: [[parseFloat(lng), parseFloat(lat)], radiusRad] } },
      }).populate('donorId', 'name location').populate({ path: 'claimedBy', populate: { path: 'ngoId', select: 'name location' } });
    } else {
      donations = await FoodDonation.find(filter)
        .populate('donorId', 'name location')
        .populate({ path: 'claimedBy', populate: { path: 'ngoId', select: 'name location' } })
        .limit(20);
    }

    // Exclude donations that already have an active assignment
    const assignedDonationIds = await VolunteerAssignment.distinct('donationId', {
      status: { $in: ['assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delayed'] },
    });
    const assignedSet = new Set(assignedDonationIds.map(id => id.toString()));
    const available = donations.filter(d => !assignedSet.has(d._id.toString()));

    res.json({ success: true, tasks: available });
  } catch (err) { next(err); }
};

exports.acceptTask = async (req, res, next) => {
  try {
    // Strictly enforce admin verification for volunteers
    if (req.user.volunteerProfile?.verificationStatus !== 'approved') {
      return res.status(403).json({
        success: false,
        message: 'Your volunteer account must be verified by an admin before accepting delivery tasks',
        code: 'VOLUNTEER_NOT_VERIFIED',
      });
    }

    const { donationId } = req.body;
    const donation = await FoodDonation.findById(donationId);
    if (!donation || donation.status !== 'claimed') {
      return res.status(400).json({ success: false, message: 'Task not available (donation must have a donor-approved claim)' });
    }
    if (new Date() > new Date(donation.availableUntil)) {
      return res.status(400).json({ success: false, message: 'Donation has expired' });
    }

    const existing = await VolunteerAssignment.findOne({
      donationId,
      status: { $in: ['assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delayed'] },
    });
    if (existing) return res.status(409).json({ success: false, message: 'Task already assigned' });

    // Require an approved volunteer-needed claim
    const claim = await DonationClaim.findOne({
      donationId,
      needsVolunteer: true,
      status: 'approved',
    });
    if (!claim) return res.status(400).json({ success: false, message: 'No approved volunteer-needed claim found for this donation' });
    const pickupQrToken = generateToken();
    const deliveryCode = crypto.randomInt(100000, 999999).toString();

    const assignment = await VolunteerAssignment.create({
      donationId, claimId: claim._id, volunteerId: req.user._id,
      pickupQrToken, pickupTokenExpiry: new Date(Date.now() + 24 * 60 * 60 * 1000),
      deliveryCode, deliveryCodeExpiry: new Date(Date.now() + 48 * 60 * 60 * 1000),
      quantityDispatched: claim.requestedQuantity || donation.quantity,
      timeline: [{ status: 'assigned', actor: req.user._id, note: 'Volunteer accepted task' }],
    });

    donation.status = 'volunteer_assigned';
    donation.assignedVolunteer = req.user._id;
    donation.timeline.push({ status: 'volunteer_assigned', actor: req.user._id, note: `Volunteer ${req.user.name} assigned` });
    await donation.save();

    await notificationService.create(donation.donorId, 'volunteer_assigned', 'Volunteer Assigned', `${req.user.name} will pick up your donation "${donation.title}"`, 'assignment', assignment._id);
    await notificationService.create(claim.ngoId, 'volunteer_assigned', 'Volunteer Assigned', `${req.user.name} will pick up and deliver "${donation.title}"`, 'assignment', assignment._id);

    res.status(201).json({ success: true, assignment });
  } catch (err) { next(err); }
};

exports.getMyAssignments = async (req, res, next) => {
  try {
    const { status, volunteerId } = req.query;
    const filter = req.user.role === 'admin'
      ? (volunteerId ? { volunteerId } : {})
      : { volunteerId: req.user._id };
    if (status) filter.status = status;

    const assignments = await VolunteerAssignment.find(filter)
      .populate('volunteerId', 'name email volunteerProfile')
      .populate({ path: 'donationId', populate: { path: 'donorId', select: 'name location' } })
      .populate({ path: 'claimId', populate: { path: 'ngoId', select: 'name orgProfile location' } })
      .sort({ createdAt: -1 });

    res.json({ success: true, assignments });
  } catch (err) { next(err); }
};

exports.getAssignmentByDonation = async (req, res, next) => {
  try {
    const assignment = await VolunteerAssignment.findOne({ donationId: req.params.donationId })
      .populate('volunteerId', 'name volunteerProfile')
      .populate('claimId', 'ngoId deliveryType dropAddress')
      .sort({ createdAt: -1 });
    if (!assignment) return res.status(404).json({ success: false, message: 'No assignment found' });

    const donation = await FoodDonation.findById(req.params.donationId).select('donorId');
    const userId = req.user._id.toString();
    const isDonor = donation && donation.donorId.toString() === userId;
    const isNgo = assignment.claimId?.ngoId?.toString() === userId;
    const isVolunteer = assignment.volunteerId?._id?.toString() === userId;

    if (!isDonor && !isNgo && !isVolunteer && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const safeAssignment = assignment.toObject();
    delete safeAssignment.pickupQrToken;
    // Expose 6-digit deliveryCode ONLY to the owning NGO (or admin) after pickup is verified and before delivery completes
    const canSeeDeliveryCode = (isNgo || req.user.role === 'admin') && Boolean(assignment.pickupVerifiedAt) && !assignment.deliveryVerifiedAt;
    if (!canSeeDeliveryCode) {
      delete safeAssignment.deliveryCode;
    }

    res.json({ success: true, assignment: safeAssignment });
  } catch (err) { next(err); }
};

exports.getQRCode = async (req, res, next) => {
  try {
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });

    const isVolunteer = assignment.volunteerId.toString() === req.user._id.toString();
    let isDonor = false;
    if (req.user.role === 'donor') {
      const donation = await FoodDonation.findById(assignment.donationId).select('donorId');
      isDonor = donation && donation.donorId.toString() === req.user._id.toString();
    }
    if (!isVolunteer && !isDonor && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    if (new Date() > assignment.pickupTokenExpiry) {
      return res.status(400).json({ success: false, message: 'QR token has expired' });
    }

    // QR encodes only the token, not personal data
    const qrDataUrl = await QRCode.toDataURL(assignment.pickupQrToken, { errorCorrectionLevel: 'H', width: 300 });
    const shortCode = assignment.pickupQrToken.slice(0, 6).toUpperCase();
    res.json({ success: true, qrCode: qrDataUrl, token: assignment.pickupQrToken, shortCode, expiresAt: assignment.pickupTokenExpiry });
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

    const submitted = (token || '').trim();
    const expectedShortCode = assignment.pickupQrToken.slice(0, 6).toUpperCase();
    const isMatch = submitted === assignment.pickupQrToken || submitted.toUpperCase() === expectedShortCode;
    if (!isMatch) {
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

    const submitted = (token || '').trim();
    const expectedShortCode = assignment.pickupQrToken.slice(0, 6).toUpperCase();
    const isMatch = submitted === assignment.pickupQrToken || submitted.toUpperCase() === expectedShortCode;
    if (!isMatch) {
      assignment.failedVerificationAttempts += 1;
      await assignment.save();
      return res.status(400).json({ success: false, message: 'Invalid QR code or pickup code. Make sure the volunteer shows the right code.' });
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
    const { code, foodConditionOk, deliveryNotes } = req.body;
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });

    if (['cancelled', 'delivery_failed', 'completed'].includes(assignment.status)) {
      return res.status(400).json({ success: false, message: `Cannot verify delivery in status: ${assignment.status}` });
    }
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

    if ((assignment.failedDeliveryAttempts || 0) >= 5) {
      return res.status(429).json({ success: false, message: 'Too many failed delivery code attempts. Please contact an admin.' });
    }

    if (assignment.deliveryCode !== String(code).trim()) {
      assignment.failedDeliveryAttempts = (assignment.failedDeliveryAttempts || 0) + 1;
      await assignment.save();
      const left = Math.max(0, 5 - assignment.failedDeliveryAttempts);
      return res.status(400).json({
        success: false,
        message: left > 0 ? `Invalid delivery code (${left} attempt${left === 1 ? '' : 's'} remaining)` : 'Invalid delivery code. Maximum attempts reached; contact an admin.',
      });
    }

    assignment.deliveryVerifiedAt = new Date();
    assignment.status = 'completed';
    if (foodConditionOk !== undefined) assignment.foodConditionOk = Boolean(foodConditionOk);
    if (deliveryNotes) assignment.deliveryNotes = deliveryNotes;

    const donation = await FoodDonation.findById(assignment.donationId);
    const ngoUser = claim ? await User.findById(claim.ngoId).select('location') : null;

    // Compute distance (km) and delivery duration (minutes) server-side
    const pickupCoords = donation?.location?.coordinates;
    const ngoCoords = ngoUser?.location?.coordinates;
    if (pickupCoords?.length === 2 && ngoCoords?.length === 2 && (pickupCoords[0] !== 0 || pickupCoords[1] !== 0) && (ngoCoords[0] !== 0 || ngoCoords[1] !== 0)) {
      assignment.distanceKm = Math.round(haversineKm(pickupCoords, ngoCoords) * 100) / 100;
    }
    if (assignment.pickupVerifiedAt) {
      const mins = Math.max(1, Math.round((assignment.deliveryVerifiedAt - new Date(assignment.pickupVerifiedAt)) / 60000));
      assignment.durationMinutes = mins;
    }
    if (donation?.availableUntil) {
      const hoursLeftAtAccept = (new Date(donation.availableUntil) - new Date(assignment.createdAt)) / 3600000;
      if (hoursLeftAtAccept <= 2) assignment.isUrgent = true;
    }

    assignment.timeline.push({ status: 'completed', actor: req.user._id, note: 'Delivery confirmed' });
    await assignment.save();

    donation.status = 'completed';
    donation.timeline.push({ status: 'completed', actor: req.user._id, note: 'Delivery confirmed' });
    await donation.save();

    // Mark associated claim as completed
    if (claim && claim.status !== 'completed') {
      claim.status = 'completed';
      claim.timeline.push({ status: 'completed', actor: req.user._id, note: 'Delivery confirmed' });
      await claim.save();
    }

    // Create VolunteerPayment record (platform-managed primary payment system)
    let payment = await VolunteerPayment.findOne({ assignmentId: assignment._id });
    if (!payment) {
      const breakdown = await rewardsService.calculatePayment(assignment, donation);
      payment = await VolunteerPayment.create({
        volunteerId: assignment.volunteerId,
        ngoId: claim?.ngoId || undefined,
        assignmentId: assignment._id,
        donationId: donation._id,
        ...breakdown,
        status: 'available',
        timeline: [{ status: 'available', actor: req.user._id, note: 'Earnings unlocked upon verified delivery' }],
      });
      assignment.paymentId = payment._id;
      await assignment.save();

      // Increment volunteer stats atomically
      await User.findByIdAndUpdate(assignment.volunteerId, {
        $inc: {
          'volunteerProfile.completedDeliveries': 1,
          'volunteerProfile.totalEarnings': breakdown.totalAmount,
        },
      });

      await notificationService.create(
        assignment.volunteerId, 'earnings_available', `₹${breakdown.totalAmount} Earnings Available`,
        `You earned ₹${breakdown.totalAmount} for delivering "${donation.title}". You can now request a payout.`,
        'payment', payment._id
      );
    }

    // Award delivery impact points & check achievements via rewardsService
    const pointsAwarded = await rewardsService.awardDeliveryPoints(assignment, assignment.volunteerId);

    // Award donor impact score
    await User.findByIdAndUpdate(donation.donorId, { $inc: { impactScore: 15 } });

    await AuditLog.create({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'delivery_verified',
      entityType: 'assignment',
      entityId: assignment._id,
      meta: { pointsAwarded, paymentId: payment?._id, totalAmount: payment?.totalAmount },
    });
    await notificationService.create(donation.donorId, 'delivery_confirmed', 'Delivery Confirmed!', `Your donation "${donation.title}" was successfully delivered.`, 'donation', donation._id);
    await notificationService.create(assignment.volunteerId, 'delivery_confirmed', 'Delivery Complete!', `You completed delivery for "${donation.title}" (+${pointsAwarded} pts, ₹${payment?.totalAmount || 0}).`, 'assignment', assignment._id);
    if (claim?.ngoId) {
      await notificationService.create(claim.ngoId, 'delivery_confirmed', 'Delivery Confirmed!', `Delivery of "${donation.title}" has been confirmed.`, 'claim', claim._id);
    }

    res.json({ success: true, message: 'Delivery confirmed', assignment, pointsAwarded, payment });
  } catch (err) { next(err); }
};

// NGO looks up assignment by their claim ID
exports.getAssignmentByClaim = async (req, res, next) => {
  try {
    const assignment = await VolunteerAssignment.findOne({ claimId: req.params.claimId })
      .populate('volunteerId', 'name volunteerProfile')
      .sort({ createdAt: -1 });
    if (!assignment) return res.status(404).json({ success: false, message: 'No assignment found' });

    const claim = await DonationClaim.findById(req.params.claimId);
    if (!claim || claim.ngoId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    res.json({ success: true, assignment });
  } catch (err) { next(err); }
};

// Volunteer pushes their GPS location during active assignment
exports.updateLocation = async (req, res, next) => {
  try {
    const { lat, lng } = req.body;
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });
    if (assignment.volunteerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    assignment.volunteerLocation = { lat: parseFloat(lat), lng: parseFloat(lng) };
    assignment.locationUpdatedAt = new Date();
    await assignment.save();
    res.json({ success: true });
  } catch (err) { next(err); }
};

// Donor or NGO polls volunteer location
exports.trackAssignment = async (req, res, next) => {
  try {
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId)
      .populate('volunteerId', 'name volunteerProfile')
      .populate({ path: 'donationId', select: 'title pickupAddress location donorId' })
      .populate({ path: 'claimId', populate: { path: 'ngoId', select: 'name location' } });
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });

    const userId = req.user._id.toString();
    const isDonor = assignment.donationId?.donorId?.toString() === userId;
    const isNgo = assignment.claimId?.ngoId?._id?.toString() === userId;
    const isVolunteer = assignment.volunteerId?._id?.toString() === userId;
    if (!isDonor && !isNgo && !isVolunteer && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    res.json({
      success: true,
      volunteerLocation: assignment.volunteerLocation,
      locationUpdatedAt: assignment.locationUpdatedAt,
      status: assignment.status,
      volunteerName: assignment.volunteerId?.name,
      pickupCoords: assignment.donationId?.location?.coordinates,
      ngoCoords: assignment.claimId?.ngoId?.location?.coordinates,
      pickupVerifiedAt: assignment.pickupVerifiedAt,
      deliveryVerifiedAt: assignment.deliveryVerifiedAt,
      proofPhoto: assignment.proofPhoto,
      timeline: assignment.timeline,
    });
  } catch (err) { next(err); }
};

// NGO pays volunteer fee after delivery is complete
exports.payFee = async (req, res, next) => {
  try {
    const { amount, note } = req.body;
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId)
      .populate('claimId');
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });
    if (assignment.status !== 'completed') {
      return res.status(400).json({ success: false, message: 'Can only pay after delivery is completed' });
    }
    const isNgo = assignment.claimId?.ngoId?.toString() === req.user._id.toString();
    if (!isNgo) return res.status(403).json({ success: false, message: 'Only the NGO that claimed this donation can pay the volunteer' });
    if (assignment.feeStatus === 'paid') {
      return res.status(400).json({ success: false, message: 'Fee already marked as paid' });
    }

    assignment.volunteerFee = parseFloat(amount);
    assignment.feeStatus = 'paid';
    assignment.feePaidAt = new Date();
    assignment.feeNote = note || '';
    await assignment.save();

    await notificationService.create(
      assignment.volunteerId, 'fee_paid', 'Payment Received!',
      `You received ₹${amount} for your delivery. ${note || ''}`,
      'assignment', assignment._id
    );
    await AuditLog.create({ actor: req.user._id, actorRole: 'ngo', action: 'volunteer_fee_paid', entityType: 'assignment', entityId: assignment._id, meta: { amount: parseFloat(amount), note } });

    res.json({ success: true, message: `₹${amount} marked as paid to volunteer`, assignment });
  } catch (err) { next(err); }
};

// Volunteer submits proof of delivery — photo + quantity received + GPS + NGO rep name
exports.submitProof = async (req, res, next) => {
  try {
    const assignment = await VolunteerAssignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });
    if (assignment.volunteerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    if (assignment.status !== 'completed') {
      return res.status(400).json({ success: false, message: 'Proof can only be submitted after delivery is confirmed' });
    }

    const { quantityReceived, deliveryLat, deliveryLng, ngoRepName, foodConditionOk } = req.body;
    if (quantityReceived !== undefined && quantityReceived !== '') {
      const parsedQty = parseFloat(quantityReceived);
      if (Number.isNaN(parsedQty) || parsedQty < 0) {
        return res.status(400).json({ success: false, message: 'Quantity received must be a non-negative number' });
      }
      assignment.quantityReceived = parsedQty;
    }
    if (deliveryLat !== undefined && deliveryLat !== '' && deliveryLng !== undefined && deliveryLng !== '') {
      const lat = parseFloat(deliveryLat);
      const lng = parseFloat(deliveryLng);
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        assignment.deliveryGps = { lat, lng };
      }
    }
    if (ngoRepName !== undefined && String(ngoRepName).trim()) {
      assignment.deliveryNgoConfirmedBy = String(ngoRepName).trim();
    }
    if (foodConditionOk !== undefined) {
      assignment.foodConditionOk = foodConditionOk === true || foodConditionOk === 'true';
    }
    if (req.file) assignment.proofPhoto = `/uploads/${req.file.filename}`;

    if (!req.file && !assignment.proofPhoto && assignment.quantityReceived === undefined && !assignment.deliveryNgoConfirmedBy) {
      return res.status(400).json({ success: false, message: 'Please provide a proof photo or delivery confirmation details' });
    }

    assignment.timeline.push({
      status: 'completed',
      actor: req.user._id,
      note: `Proof submitted${assignment.quantityReceived !== undefined ? ` · Qty received: ${assignment.quantityReceived}` : ''}${assignment.deliveryNgoConfirmedBy ? ` · Confirmed by: ${assignment.deliveryNgoConfirmedBy}` : ''}`,
    });
    await assignment.save();

    await AuditLog.create({
      actor: req.user._id,
      actorRole: 'volunteer',
      action: 'proof_submitted',
      entityType: 'assignment',
      entityId: assignment._id,
      meta: {
        quantityReceived: assignment.quantityReceived,
        ngoRepName: assignment.deliveryNgoConfirmedBy,
        hasPhoto: Boolean(assignment.proofPhoto),
      },
    });

    // Award accurate quantity bonus if proof confirms >= 95% quantity delivered (deduplicated)
    let bonusPoints = 0;
    if (assignment.quantityDispatched && assignment.quantityReceived !== undefined) {
      const ratio = assignment.quantityReceived / assignment.quantityDispatched;
      if (ratio >= 0.95) {
        const cfg = await rewardsService.getConfig();
        const tx = await rewardsService.awardPoints(
          assignment.volunteerId, cfg.pointsAccurateQty, 'accurate_quantity_bonus',
          'Delivered accurate quantity (≥95%)', assignment._id
        );
        if (tx) {
          bonusPoints = tx.points;
          await rewardsService.checkAndGrantAchievements(assignment.volunteerId);
        }
      }
    }

    res.json({ success: true, message: 'Proof of delivery recorded', assignment, bonusPoints });
  } catch (err) { next(err); }
};
