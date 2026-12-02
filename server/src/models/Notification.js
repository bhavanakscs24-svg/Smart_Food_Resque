const mongoose = require('mongoose');

const NOTIFICATION_TYPES = [
  'new_match', 'claim_request', 'claim_approved', 'claim_rejected',
  'volunteer_assigned', 'pickup_deadline', 'pickup_confirmed',
  'delivery_confirmed', 'donation_cancelled', 'donation_expired',
  'verification_decision', 'safety_report', 'dispute', 'system'
];

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  isRead: { type: Boolean, default: false },
  entityType: { type: String, enum: ['donation', 'claim', 'assignment', 'user', 'report'] },
  entityId: mongoose.Schema.Types.ObjectId,
  link: String,
}, { timestamps: true });

notificationSchema.index({ userId: 1, isRead: 1 });
notificationSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
