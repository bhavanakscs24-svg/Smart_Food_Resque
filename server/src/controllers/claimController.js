const FoodDonation = require('../models/FoodDonation');
const DonationClaim = require('../models/DonationClaim');
const User = require('../models/User');
const { AuditLog } = require('../models/AuditLog');
const notificationService = require('../services/notificationService');
const { haversineKm } = require('../services/matchingService');

const MAX_NGO_DISTANCE_KM = 20;
const hasValidCoords = (coords) => Array.isArray(coords) && coords.length === 2 && (coords[0] !== 0 || coords[1] !== 0);

exports.createClaim = async (req, res, next) => {
  try {
    // Strictly enforce admin verification for NGOs
    if (req.user.orgProfile?.verificationStatus !== 'approved') {
      return res.status(403).json({
        success: false,
        message: 'Your organization must be verified by an admin before claiming donations',
        code: 'NGO_NOT_VERIFIED',
      });
    }

    const { donationId, requestedQuantity, message, needsVolunteer, preferredPickupTime, deliveryType, dropAddress } = req.body;

    const donation = await FoodDonation.findById(donationId);
    if (!donation) throw Object.assign(new Error('Donation not found'), { status: 404 });
    if (!['available', 'claim_requested'].includes(donation.status)) {
      throw Object.assign(new Error('Donation is not available for claiming'), { status: 400 });
    }
    if (new Date() > new Date(donation.availableUntil)) {
      throw Object.assign(new Error('Donation has expired and can no longer be claimed'), { status: 400 });
    }

    // Enforce 20 km service radius between NGO and donor pickup location
    const ngoCoords = req.user.location?.coordinates;
    const donationCoords = donation.location?.coordinates;
    if (hasValidCoords(ngoCoords) && hasValidCoords(donationCoords)) {
      const distKm = haversineKm(donationCoords, ngoCoords);
      if (distKm > MAX_NGO_DISTANCE_KM) {
        throw Object.assign(
          new Error(`This donation is ${distKm.toFixed(1)} km away, which exceeds the ${MAX_NGO_DISTANCE_KM} km service radius`),
          { status: 400 }
        );
      }
    }

    const existingClaim = await DonationClaim.findOne({ donationId, ngoId: req.user._id, status: { $in: ['pending', 'approved'] } });
    if (existingClaim) throw Object.assign(new Error('You already have an active claim for this donation'), { status: 409 });

    const qty = Number(requestedQuantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw Object.assign(new Error('Requested quantity must be greater than 0'), { status: 400 });
    }
    if (qty > donation.quantity) {
      throw Object.assign(new Error(`Only ${donation.quantity} ${donation.quantityUnit} available`), { status: 400 });
    }

    const resolvedDeliveryType = deliveryType || (needsVolunteer ? 'volunteer' : 'self_pickup');
    if (resolvedDeliveryType === 'direct_drop' && !dropAddress?.trim()) {
      throw Object.assign(new Error('Drop-off address is required for direct drop'), { status: 400 });
    }

    const claim = await DonationClaim.create({
      donationId, ngoId: req.user._id, requestedQuantity: qty, message,
      needsVolunteer: resolvedDeliveryType === 'volunteer',
      deliveryType: resolvedDeliveryType,
      dropAddress: resolvedDeliveryType === 'direct_drop' ? dropAddress.trim() : undefined,
      preferredPickupTime,
      timeline: [{ status: 'pending', actor: req.user._id, note: 'Claim submitted' }],
    });

    // Reserve claimedQuantity only when donor approves; competing pending claims can still request up to donation.quantity
    donation.claimedQuantity = 0;
    donation.status = 'claim_requested';
    donation.timeline.push({ status: 'claim_requested', actor: req.user._id, note: `Claim by ${req.user.name}` });
    await donation.save();

    const deliveryNote = resolvedDeliveryType === 'volunteer' ? ' (needs volunteer)' : resolvedDeliveryType === 'direct_drop' ? ` (direct drop to: ${dropAddress.trim()})` : ' (self pickup)';
    await notificationService.create(donation.donorId, 'claim_request', 'New Claim Request', `${req.user.name} has requested your donation "${donation.title}"${deliveryNote}`, 'claim', claim._id);

    res.status(201).json({ success: true, claim });
  } catch (err) { next(err); }
};

exports.getClaims = async (req, res, next) => {
  try {
    const { donationId } = req.params;
    const donation = await FoodDonation.findById(donationId);
    if (!donation) return res.status(404).json({ success: false, message: 'Donation not found' });

    const isOwner = donation.donorId.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') return res.status(403).json({ success: false, message: 'Not authorized' });

    const claims = await DonationClaim.find({ donationId }).populate('ngoId', 'name email orgProfile location');
    res.json({ success: true, claims });
  } catch (err) { next(err); }
};

exports.myClaims = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    const filter = { ngoId: req.user._id };
    if (status) filter.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [claims, total] = await Promise.all([
      DonationClaim.find(filter).populate('donationId').sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      DonationClaim.countDocuments(filter),
    ]);

    // Attach assignment ID and delivery code for active/picked-up deliveries
    const VolunteerAssignment = require('../models/VolunteerAssignment');
    const claimsWithAssignment = await Promise.all(claims.map(async (c) => {
      const obj = c.toObject();
      let asgn = await VolunteerAssignment.findOne({ claimId: c._id })
        .sort({ createdAt: -1 })
        .select('_id status deliveryCode pickupVerifiedAt deliveryVerifiedAt');
      if (!asgn && c.status === 'approved' && c.donationId?._id) {
        asgn = await VolunteerAssignment.findOne({ donationId: c.donationId._id })
          .sort({ createdAt: -1 })
          .select('_id status deliveryCode pickupVerifiedAt deliveryVerifiedAt');
      }
      if (asgn) {
        obj.assignmentId = asgn._id;
        obj.assignmentStatus = asgn.status;
        obj.pickupVerifiedAt = asgn.pickupVerifiedAt || null;
        // Expose delivery code once food is picked up and not yet delivered (even if delayed)
        if ((asgn.pickupVerifiedAt || ['picked_up', 'in_transit'].includes(asgn.status)) && !asgn.deliveryVerifiedAt) {
          obj.deliveryCode = asgn.deliveryCode || null;
        }
      }
      return obj;
    }));

    res.json({ success: true, claims: claimsWithAssignment, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.respondToClaim = async (req, res, next) => {
  try {
    const { claimId } = req.params;
    const { action, rejectionReason } = req.body;

    const claim = await DonationClaim.findById(claimId);
    if (!claim) throw Object.assign(new Error('Claim not found'), { status: 404 });

    const donation = await FoodDonation.findById(claim.donationId);
    if (!donation) throw Object.assign(new Error('Donation not found'), { status: 404 });

    const isOwner = donation.donorId.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') throw Object.assign(new Error('Not authorized'), { status: 403 });

    if (claim.status !== 'pending') throw Object.assign(new Error('Claim is no longer pending'), { status: 400 });

    if (action === 'approve') {
      if (donation.status !== 'claim_requested') {
        throw Object.assign(new Error(`Cannot approve claim when donation status is ${donation.status}`), { status: 400 });
      }

      claim.status = 'approved';
      claim.timeline.push({ status: 'approved', actor: req.user._id, note: 'Claim approved by donor' });
      donation.status = 'claimed';
      donation.claimedBy = claim._id;
      donation.claimedQuantity = claim.requestedQuantity;
      donation.timeline.push({ status: 'claimed', actor: req.user._id, note: 'Donation claimed' });

      // Auto-reject any competing pending claims on the same donation
      const competingClaims = await DonationClaim.find({
        donationId: donation._id,
        _id: { $ne: claim._id },
        status: 'pending',
      });
      for (const other of competingClaims) {
        other.status = 'rejected';
        other.rejectionReason = 'Another claim was approved for this donation';
        other.timeline.push({ status: 'rejected', actor: req.user._id, note: other.rejectionReason });
        await other.save();
        await notificationService.create(
          other.ngoId, 'claim_rejected', 'Claim Not Selected',
          `Another organization's claim for "${donation.title}" was approved.`,
          'claim', other._id
        );
      }

      await notificationService.create(claim.ngoId, 'claim_approved', 'Claim Approved!', `Your claim for "${donation.title}" has been approved.`, 'claim', claim._id);
    } else {
      claim.status = 'rejected';
      claim.rejectionReason = rejectionReason;
      claim.timeline.push({ status: 'rejected', actor: req.user._id, note: rejectionReason || 'Claim rejected' });

      const remainingPending = await DonationClaim.countDocuments({
        donationId: donation._id,
        _id: { $ne: claim._id },
        status: 'pending',
      });
      if (remainingPending === 0 && donation.status === 'claim_requested') {
        donation.status = 'available';
      }
      if (donation.status === 'available' || donation.status === 'claim_requested') {
        donation.claimedQuantity = 0;
      }

      await notificationService.create(claim.ngoId, 'claim_rejected', 'Claim Rejected', `Your claim for "${donation.title}" was not approved.`, 'claim', claim._id);
    }

    await claim.save();
    await donation.save();

    res.json({ success: true, claim });
  } catch (err) { next(err); }
};

exports.cancelClaim = async (req, res, next) => {
  try {
    const claim = await DonationClaim.findById(req.params.claimId);
    if (!claim) throw Object.assign(new Error('Claim not found'), { status: 404 });

    const isOwner = claim.ngoId.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') throw Object.assign(new Error('Not authorized'), { status: 403 });
    if (!['pending', 'approved'].includes(claim.status)) throw Object.assign(new Error('Cannot cancel this claim'), { status: 400 });

    // Block cancellation if volunteer is already assigned
    const donation = await FoodDonation.findById(claim.donationId);
    if (['volunteer_assigned', 'pickup_in_progress', 'picked_up', 'delayed'].includes(donation.status)) {
      throw Object.assign(new Error('Cannot cancel — a volunteer has already been assigned for pickup'), { status: 400 });
    }
    if (claim.status === 'approved') {
      donation.claimedQuantity = 0;
    }
    if (donation.claimedBy?.toString() === claim._id.toString()) {
      donation.claimedBy = undefined;
    }

    const otherPending = await DonationClaim.countDocuments({
      donationId: donation._id,
      _id: { $ne: claim._id },
      status: 'pending',
    });
    if (donation.status !== 'cancelled' && donation.status !== 'expired') {
      donation.status = otherPending > 0 ? 'claim_requested' : 'available';
      donation.claimedQuantity = 0;
    }

    claim.status = 'cancelled';
    claim.timeline.push({ status: 'cancelled', actor: req.user._id, note: 'Claim cancelled' });

    await claim.save();
    await donation.save();

    res.json({ success: true, message: 'Claim cancelled' });
  } catch (err) { next(err); }
};

// Confirm completion for self_pickup or direct_drop claims (no volunteer needed)
exports.completeDirectClaim = async (req, res, next) => {
  try {
    const { note } = req.body || {};
    const claim = await DonationClaim.findById(req.params.claimId);
    if (!claim) return res.status(404).json({ success: false, message: 'Claim not found' });

    const donation = await FoodDonation.findById(claim.donationId);
    if (!donation) return res.status(404).json({ success: false, message: 'Donation not found' });

    const userId = req.user._id.toString();
    const isNgo = claim.ngoId.toString() === userId;
    const isDonor = donation.donorId.toString() === userId;
    if (!isNgo && !isDonor && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    if (claim.deliveryType === 'volunteer' || claim.needsVolunteer) {
      return res.status(400).json({ success: false, message: 'Volunteer deliveries must be completed via QR pickup and delivery code verification' });
    }
    if (claim.status !== 'approved') {
      return res.status(400).json({ success: false, message: `Claim cannot be completed in status: ${claim.status}` });
    }
    if (!['claimed', 'pickup_in_progress', 'delivered'].includes(donation.status)) {
      return res.status(400).json({ success: false, message: `Donation cannot be completed in status: ${donation.status}` });
    }

    const modeLabel = claim.deliveryType === 'direct_drop' ? 'Direct drop' : 'Self pickup';
    const completionNote = note || `${modeLabel} handover confirmed by ${req.user.role}`;

    claim.status = 'completed';
    claim.timeline.push({ status: 'completed', actor: req.user._id, note: completionNote });
    await claim.save();

    donation.status = 'completed';
    donation.timeline.push({ status: 'completed', actor: req.user._id, note: completionNote });
    await donation.save();

    // Award donor impact score
    await User.findByIdAndUpdate(donation.donorId, { $inc: { impactScore: 15 } });

    await AuditLog.create({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'direct_delivery_completed',
      entityType: 'claim',
      entityId: claim._id,
      meta: { deliveryType: claim.deliveryType, donationId: donation._id },
    });

    await notificationService.create(
      donation.donorId, 'delivery_confirmed', 'Donation Handover Complete!',
      `Your donation "${donation.title}" has been marked completed (${modeLabel.toLowerCase()}).`,
      'donation', donation._id
    );
    await notificationService.create(
      claim.ngoId, 'delivery_confirmed', 'Receipt Confirmed!',
      `Your claim for "${donation.title}" is now marked completed (${modeLabel.toLowerCase()}).`,
      'claim', claim._id
    );

    res.json({ success: true, message: `${modeLabel} marked as completed`, claim, donation });
  } catch (err) { next(err); }
};
