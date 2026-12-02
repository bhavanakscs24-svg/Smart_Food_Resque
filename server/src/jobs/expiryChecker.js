require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const connectDB = require('../config/db');
const FoodDonation = require('../models/FoodDonation');
const notificationService = require('../services/notificationService');

const runExpiryCheck = async () => {
  await connectDB();
  const now = new Date();

  // Expire overdue available/claim_requested donations
  const expired = await FoodDonation.find({
    status: { $in: ['available', 'claim_requested', 'draft'] },
    availableUntil: { $lt: now },
  });

  for (const donation of expired) {
    donation.status = 'expired';
    donation.timeline.push({ status: 'expired', note: 'Automatically expired by system' });
    await donation.save();
    await notificationService.create(donation.donorId, 'donation_expired', 'Donation Expired', `Your donation "${donation.title}" has expired and is no longer available.`, 'donation', donation._id);
    console.log(`Expired: ${donation._id} - ${donation.title}`);
  }

  // Warn about donations expiring in < 2 hours
  const soonExpiring = await FoodDonation.find({
    status: { $in: ['available', 'claim_requested'] },
    availableUntil: { $gt: now, $lt: new Date(now.getTime() + 2 * 60 * 60 * 1000) },
  });

  for (const donation of soonExpiring) {
    await notificationService.create(donation.donorId, 'pickup_deadline', 'Donation Expiring Soon', `Your donation "${donation.title}" expires in less than 2 hours!`, 'donation', donation._id);
    console.log(`Expiry warning sent: ${donation._id}`);
  }

  console.log(`Expiry check complete. Expired: ${expired.length}, Warned: ${soonExpiring.length}`);
  process.exit(0);
};

runExpiryCheck().catch(err => { console.error(err); process.exit(1); });
