require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const connectDB = require('../config/db');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const FoodDonation = require('../models/FoodDonation');
const DonationClaim = require('../models/DonationClaim');
const notificationService = require('../services/notificationService');
const { AuditLog } = require('../models/AuditLog');

const PICKUP_DEADLINE_HOURS = 2;    // volunteer must pick up within 2h of accepting
const DELIVERY_DEADLINE_HOURS = 4;  // volunteer must deliver within 4h of pickup
const LOCATION_STALE_MINUTES = 30;  // GPS not updated for 30min = stale

const runDelayCheck = async () => {
  await connectDB();
  const now = new Date();
  let flagged = 0;

  const active = await VolunteerAssignment.find({
    status: { $in: ['assigned', 'accepted', 'pickup_in_progress', 'picked_up'] },
  }).populate('donationId').populate('claimId');

  for (const a of active) {
    const donation = a.donationId;
    if (!donation) continue;

    const assignedAt = new Date(a.createdAt);
    const hoursSinceAssigned = (now - assignedAt) / 3600000;

    // 1. Pickup not done within deadline
    if (!a.pickupVerifiedAt && hoursSinceAssigned > PICKUP_DEADLINE_HOURS) {
      if (a.status !== 'delayed' && a.status !== 'reassignment_required') {
        a.status = 'delayed';
        a.timeline.push({ status: 'delayed', note: `Pickup not completed within ${PICKUP_DEADLINE_HOURS}h` });
        await a.save();

        donation.status = 'delayed';
        donation.timeline.push({ status: 'delayed', note: 'Volunteer did not pick up in time' });
        await donation.save();

        await notificationService.create(a.volunteerId, 'pickup_overdue', 'Pickup Overdue', `You have not picked up "${donation.title}" yet. Please act immediately or the task will be reassigned.`, 'assignment', a._id);
        await notificationService.create(donation.donorId, 'pickup_delayed', 'Pickup Delayed', `Volunteer has not picked up "${donation.title}" yet. Admin has been alerted.`, 'donation', donation._id);
        if (a.claimId?.ngoId) await notificationService.create(a.claimId.ngoId, 'pickup_delayed', 'Pickup Delayed', `Delivery of "${donation.title}" is delayed.`, 'assignment', a._id);

        await AuditLog.create({ actorRole: 'system', action: 'assignment_delayed', entityType: 'assignment', entityId: a._id, details: { reason: 'pickup_overdue' } });
        flagged++;
      }
    }

    // 2. Delivery not done within deadline after pickup
    if (a.pickupVerifiedAt && !a.deliveryVerifiedAt) {
      const hoursSincePickup = (now - new Date(a.pickupVerifiedAt)) / 3600000;
      if (hoursSincePickup > DELIVERY_DEADLINE_HOURS && a.status !== 'delayed') {
        a.status = 'delayed';
        a.timeline.push({ status: 'delayed', note: `Delivery not completed within ${DELIVERY_DEADLINE_HOURS}h of pickup` });
        await a.save();

        donation.status = 'delayed';
        donation.timeline.push({ status: 'delayed', note: 'Delivery overdue after pickup' });
        await donation.save();

        await notificationService.create(a.volunteerId, 'delivery_overdue', 'Delivery Overdue', `Please deliver "${donation.title}" immediately. It has been ${hoursSincePickup.toFixed(0)}h since pickup.`, 'assignment', a._id);
        if (a.claimId?.ngoId) await notificationService.create(a.claimId.ngoId, 'delivery_delayed', 'Delivery Delayed', `"${donation.title}" was picked up but not yet delivered. Volunteer has been notified.`, 'assignment', a._id);

        await AuditLog.create({ actorRole: 'system', action: 'delivery_delayed', entityType: 'assignment', entityId: a._id, details: { hoursSincePickup } });
        flagged++;
      }
    }

    // 3. Stale GPS — volunteer location not updated for 30min during active delivery
    if (a.pickupVerifiedAt && !a.deliveryVerifiedAt && a.locationUpdatedAt) {
      const staleMinutes = (now - new Date(a.locationUpdatedAt)) / 60000;
      if (staleMinutes > LOCATION_STALE_MINUTES) {
        await notificationService.create(a.volunteerId, 'location_stale', 'Location Not Updating', `Your GPS location for "${donation.title}" hasn't updated in ${Math.round(staleMinutes)} minutes. Please check your app.`, 'assignment', a._id);
      }
    }

    // 4. Food expiry approaching during transit — warn NGO and volunteer
    if (donation.availableUntil) {
      const hoursToExpiry = (new Date(donation.availableUntil) - now) / 3600000;
      if (hoursToExpiry > 0 && hoursToExpiry < 1 && a.pickupVerifiedAt && !a.deliveryVerifiedAt) {
        await notificationService.create(a.volunteerId, 'expiry_critical', 'Food Expiring Soon!', `"${donation.title}" expires in less than 1 hour. Deliver immediately!`, 'assignment', a._id);
        if (a.claimId?.ngoId) await notificationService.create(a.claimId.ngoId, 'expiry_critical', 'Food Expiring Soon!', `"${donation.title}" is in transit and expires in less than 1 hour.`, 'assignment', a._id);
      }
    }

    // 5. Auto-escalate delayed assignments to reassignment_required after another 2h
    if (a.status === 'delayed') {
      const delayedEvent = a.timeline.slice().reverse().find(t => t.status === 'delayed');
      if (delayedEvent) {
        const hoursDelayed = (now - new Date(delayedEvent.timestamp)) / 3600000;
        if (hoursDelayed > 2) {
          a.status = 'reassignment_required';
          a.timeline.push({ status: 'reassignment_required', note: 'Auto-escalated after 2h delay' });
          await a.save();
          donation.status = 'reassignment_required';
          donation.timeline.push({ status: 'reassignment_required', note: 'Volunteer unresponsive — reassignment needed' });
          await donation.save();
          await AuditLog.create({ actorRole: 'system', action: 'reassignment_required', entityType: 'assignment', entityId: a._id });
          flagged++;
        }
      }
    }
  }

  console.log(`Delay check complete. Issues flagged: ${flagged}`);
  process.exit(0);
};

runDelayCheck().catch(err => { console.error(err); process.exit(1); });
