const FoodDonation = require('../models/FoodDonation');
const DonationClaim = require('../models/DonationClaim');
const notificationService = require('../services/notificationService');

exports.createClaim = async (req, res, next) => {
  try {
    const { donationId, requestedQuantity, message, needsVolunteer, preferredPickupTime, deliveryType, dropAddress } = req.body;

    const donation = await FoodDonation.findById(donationId);
    if (!donation) throw Object.assign(new Error('Donation not found'), { status: 404 });
    if (!['available', 'claim_requested'].includes(donation.status)) {
      throw Object.assign(new Error('Donation is not available for claiming'), { status: 400 });
    }

    const remaining = donation.quantity - donation.claimedQuantity;
    if (requestedQuantity > remaining) {
      throw Object.assign(new Error(`Only ${remaining} ${donation.quantityUnit} available`), { status: 400 });
    }

    const existingClaim = await DonationClaim.findOne({ donationId, ngoId: req.user._id, status: { $in: ['pending', 'approved'] } });
    if (existingClaim) throw Object.assign(new Error('You already have an active claim for this donation'), { status: 409 });

    const resolvedDeliveryType = deliveryType || (needsVolunteer ? 'volunteer' : 'self_pickup');

    const claim = await DonationClaim.create({
      donationId, ngoId: req.user._id, requestedQuantity, message,
      needsVolunteer: resolvedDeliveryType === 'volunteer',
      deliveryType: resolvedDeliveryType,
      dropAddress: resolvedDeliveryType === 'direct_drop' ? dropAddress : undefined,
      preferredPickupTime,
      timeline: [{ status: 'pending', actor: req.user._id, note: 'Claim submitted' }],
    });

    donation.claimedQuantity += requestedQuantity;
    donation.status = 'claim_requested';
    donation.timeline.push({ status: 'claim_requested', actor: req.user._id, note: `Claim by ${req.user.name}` });
    await donation.save();

    const deliveryNote = resolvedDeliveryType === 'volunteer' ? ' (needs volunteer)' : resolvedDeliveryType === 'direct_drop' ? ` (direct drop to: ${dropAddress})` : ' (self pickup)';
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

    // Attach delivery code for picked_up donations
    const VolunteerAssignment = require('../models/VolunteerAssignment');
    const claimsWithCode = await Promise.all(claims.map(async (c) => {
      const obj = c.toObject();
      if (c.donationId?.status === 'picked_up') {
        const asgn = await VolunteerAssignment.findOne({ claimId: c._id }).select('deliveryCode');
        obj.deliveryCode = asgn?.deliveryCode || null;
      }
      return obj;
    }));

    res.json({ success: true, claims: claimsWithCode, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.respondToClaim = async (req, res, next) => {
  try {
    const { claimId } = req.params;
    const { action, rejectionReason } = req.body;

    const claim = await DonationClaim.findById(claimId);
    if (!claim) throw Object.assign(new Error('Claim not found'), { status: 404 });

    const donation = await FoodDonation.findById(claim.donationId);
    const isOwner = donation.donorId.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') throw Object.assign(new Error('Not authorized'), { status: 403 });

    if (claim.status !== 'pending') throw Object.assign(new Error('Claim is no longer pending'), { status: 400 });

    if (action === 'approve') {
      claim.status = 'approved';
      claim.timeline.push({ status: 'approved', actor: req.user._id, note: 'Claim approved by donor' });
      donation.status = 'claimed';
      donation.claimedBy = claim._id;
      donation.timeline.push({ status: 'claimed', actor: req.user._id, note: 'Donation claimed' });
      await notificationService.create(claim.ngoId, 'claim_approved', 'Claim Approved!', `Your claim for "${donation.title}" has been approved.`, 'claim', claim._id);
    } else {
      claim.status = 'rejected';
      claim.rejectionReason = rejectionReason;
      claim.timeline.push({ status: 'rejected', actor: req.user._id, note: rejectionReason || 'Claim rejected' });
      donation.claimedQuantity = Math.max(0, donation.claimedQuantity - claim.requestedQuantity);
      if (donation.claimedQuantity === 0) donation.status = 'available';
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
    if (['volunteer_assigned', 'pickup_in_progress', 'picked_up'].includes(donation.status)) {
      throw Object.assign(new Error('Cannot cancel — a volunteer has already been assigned for pickup'), { status: 400 });
    }
    donation.claimedQuantity = Math.max(0, donation.claimedQuantity - claim.requestedQuantity);
    if (donation.claimedQuantity === 0 && donation.status !== 'cancelled') donation.status = 'available';

    claim.status = 'cancelled';
    claim.timeline.push({ status: 'cancelled', actor: req.user._id, note: 'Claim cancelled' });

    await claim.save();
    await donation.save();

    res.json({ success: true, message: 'Claim cancelled' });
  } catch (err) { next(err); }
};
