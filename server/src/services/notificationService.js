const Notification = require('../models/Notification');
const User = require('../models/User');
const emailService = require('./emailService');

const deriveDefaultLink = (role, type, entityType, entityId) => {
  if (entityType === 'donation' && entityId) return `/donations/${entityId}`;
  if (entityType === 'payment' || ['earnings_available', 'payout_requested', 'payout_approved', 'payout_rejected', 'payout_paid', 'payment_on_hold'].includes(type)) {
    if (role === 'admin') return '/admin/payouts';
    if (role === 'ngo') return '/ngo/payouts';
    return '/volunteer/earnings';
  }
  if (['points_awarded', 'achievement_unlocked', 'certificate_ready'].includes(type)) {
    return '/volunteer/rewards';
  }
  if (entityType === 'claim') {
    return role === 'donor' ? '/donor/donations' : '/ngo/claims';
  }
  if (entityType === 'assignment') {
    if (role === 'volunteer') return '/volunteer/assignments';
    if (role === 'ngo') return '/ngo/claims';
    if (role === 'admin') return '/admin/delays';
    return '/donor/donations';
  }
  if (type === 'verification_decision' || type === 'volunteer_verified') {
    return '/profile';
  }
  return '/notifications';
};

// In-app notification (always) + email (when EMAIL_ENABLED)
const create = async (userId, type, title, message, entityType, entityId, explicitLink = null) => {
  let user = null;
  try {
    user = await User.findById(userId).select('name email role');
  } catch (err) {
    console.error('Notification user lookup failed:', err.message);
  }

  const link = explicitLink || deriveDefaultLink(user?.role, type, entityType, entityId);

  try {
    await Notification.create({ userId, type, title, message, entityType, entityId, link });
  } catch (err) {
    console.error('Notification creation failed:', err.message);
  }

  // Send email for key operational events
  try {
    if (!user) return;

    switch (type) {
      case 'claim_request':
        await emailService.sendClaimNotification(user.email, user.name, extractTitle(message), extractNgo(message));
        break;
      case 'claim_approved':
        await emailService.sendClaimApproved(user.email, user.name, extractTitle(message));
        break;
      case 'claim_rejected':
        await emailService.sendClaimRejected(user.email, user.name, extractTitle(message));
        break;
      case 'volunteer_assigned':
      case 'task_assigned':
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
      case 'delivery_failed':
        await emailService.sendDeliveryFailed(user.email, user.name, extractTitle(message));
        break;
      case 'verification_decision':
      case 'volunteer_verified':
        await emailService.sendVerificationDecision(user.email, user.name, title, message);
        break;
      case 'payout_approved':
      case 'payout_rejected':
      case 'payout_paid':
      case 'payment_on_hold':
        await emailService.sendPayoutUpdate(user.email, user.name, title, message);
        break;
      default:
        break;
    }
  } catch (err) {
    // Email failures must never affect the main flow
    console.error('[email] Notification email failed:', err.message);
  }
};

// Helpers to extract fields cleanly from message strings
const extractTitle = (msg = '') => {
  const m = String(msg).match(/"([^"]+)"/);
  return m ? m[1] : 'your donation';
};

const extractNgo = (msg = '') => {
  const m = String(msg).match(/^(.+?)\s+has requested/);
  return m ? m[1].trim() : 'An NGO';
};

const extractVolunteer = (msg = '') => {
  const m = String(msg).match(/^(.+?)\s+will pick up/);
  return m ? m[1].trim() : 'A volunteer';
};

module.exports = { create, extractTitle, extractNgo, extractVolunteer };
