require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const connectDB = require('../config/db');
const FoodDonation = require('../models/FoodDonation');
const DonationClaim = require('../models/DonationClaim');
const Notification = require('../models/Notification');
const notificationService = require('../services/notificationService');

const WARNING_COOLDOWN_MS = 2 * 60 * 60 * 1000; // warn at most once per 2h window
let isExpiryCheckRunning = false;

const runExpiryCheck = async () => {
  if (isExpiryCheckRunning) {
    console.log('[expiryChecker] Previous run still in progress — skipping');
    return { skipped: true, expired: 0, warned: 0 };
  }
  isExpiryCheckRunning = true;

  try {
    const now = new Date();

    // Expire overdue available/claim_requested/draft donations
    const expired = await FoodDonation.find({
      status: { $in: ['available', 'claim_requested', 'draft'] },
      availableUntil: { $lt: now },
    });

    for (const donation of expired) {
      donation.status = 'expired';
      donation.claimedQuantity = 0;
      donation.timeline.push({ status: 'expired', note: 'Automatically expired by system' });
      await donation.save();

      // Cancel any pending claims on expired donations and notify those NGOs
      const pendingClaims = await DonationClaim.find({
        donationId: donation._id,
        status: 'pending',
      });
      for (const claim of pendingClaims) {
        claim.status = 'cancelled';
        claim.timeline.push({ status: 'cancelled', note: 'Donation expired before approval' });
        await claim.save();
        await notificationService.create(
          claim.ngoId, 'donation_expired', 'Claimed Donation Expired',
          `The donation "${donation.title}" has expired and your pending claim was cancelled.`,
          'donation', donation._id
        );
      }

      await notificationService.create(donation.donorId, 'donation_expired', 'Donation Expired', `Your donation "${donation.title}" has expired and is no longer available.`, 'donation', donation._id);
      console.log(`[expiryChecker] Expired: ${donation._id} - ${donation.title}`);
    }

    // Warn about donations expiring in < 2 hours (deduplicated)
    const soonExpiring = await FoodDonation.find({
      status: { $in: ['available', 'claim_requested'] },
      availableUntil: { $gt: now, $lt: new Date(now.getTime() + 2 * 60 * 60 * 1000) },
    });

    let warned = 0;
    const warningSince = new Date(Date.now() - WARNING_COOLDOWN_MS);
    for (const donation of soonExpiring) {
      const alreadyWarned = await Notification.findOne({
        userId: donation.donorId,
        type: 'pickup_deadline',
        entityId: donation._id,
        createdAt: { $gte: warningSince },
      }).select('_id');
      if (alreadyWarned) continue;

      await notificationService.create(donation.donorId, 'pickup_deadline', 'Donation Expiring Soon', `Your donation "${donation.title}" expires in less than 2 hours!`, 'donation', donation._id);
      warned++;
      console.log(`[expiryChecker] Expiry warning sent: ${donation._id}`);
    }

    console.log(`[expiryChecker] Complete. Expired: ${expired.length}, Warned: ${warned}`);
    return { skipped: false, expired: expired.length, warned };
  } finally {
    isExpiryCheckRunning = false;
  }
};

if (require.main === module) {
  connectDB()
    .then(() => runExpiryCheck())
    .then(() => process.exit(0))
    .catch(err => { console.error(err); process.exit(1); });
}

module.exports = { runExpiryCheck };
