const Notification = require('../models/Notification');
const User = require('../models/User');
const emailService = require('./emailService');

// In-app notification (always) + email (when EMAIL_ENABLED)
const create = async (userId, type, title, message, entityType, entityId) => {
  try {
    await Notification.create({ userId, type, title, message, entityType, entityId });
  } catch (err) {
    console.error('Notification creation failed:', err.message);
  }

  // Send email for key operational events
  try {
    const user = await User.findById(userId).select('name email role');
    if (!user) return;

    switch (type) {
      case 'claim_request':
        await emailService.sendClaimNotification(user.email, user.name, extractTitle(message), extractNgo(message));
        break;
      case 'claim_approved':
        await emailService.sendClaimApproved(user.email, user.name, extractTitle(message));
        break;
      case 'volunteer_assigned':
        await emailService.sendVolunteerAssigned(user.email, user.name, extractTitle(message), extractVolunteer(message));
        break;
      case 'pickup_confirmed':
        await emailService.sendPickupConfirmed(user.email, user.name, extractTitle(message));
        break;
      case 'delivery_confirmed':
        await emailService.sendDeliveryConfirmed(user.email, user.name, extractTitle(message));
        break;
      case 'pickup_delayed':
      case 'delivery_delayed':
      case 'pickup_overdue':
      case 'delivery_overdue':
        await emailService.sendDeliveryDelayed(user.email, user.name, extractTitle(message));
        break;
      case 'reassignment_required':
        await emailService.sendDeliveryFailed(user.email, user.name, extractTitle(message));
        break;
      default:
        break;
    }
  } catch (err) {
    // Email failures must never affect the main flow
    console.error('[email] Notification email failed:', err.message);
  }
};

// Simple helpers to pull the donation title out of existing message strings
// e.g. 'Your donation "Rice Meals" has been picked up.' → 'Rice Meals'
const extractTitle = (msg) => {
  const m = msg.match(/"([^"]+)"/);
  return m ? m[1] : 'your donation';
};

const extractNgo = (msg) => {
  const m = msg.match(/^([^h]+) has requested/);
  return m ? m[1].trim() : 'An NGO';
};

const extractVolunteer = (msg) => {
  const m = msg.match(/^([^ ]+(?:\s[^ ]+)*) will pick up/);
  return m ? m[1].trim() : 'A volunteer';
};

module.exports = { create };
