const mongoose = require('mongoose');

// ── Achievement definitions (seeded / admin-configurable) ─────────────────────
const achievementSchema = new mongoose.Schema({
  key:         { type: String, required: true, unique: true }, // e.g. 'first_delivery'
  title:       { type: String, required: true },
  description: String,
  icon:        { type: String, default: '🏅' },
  condition:   {
    type:      { type: String, enum: ['delivery_count', 'on_time_count', 'urgent_count', 'points_total'], required: true },
    threshold: { type: Number, required: true },
  },
  pointsReward:  { type: Number, default: 0 },
  isActive:      { type: Boolean, default: true },
  isCertificate: { type: Boolean, default: false }, // generates downloadable cert
}, { timestamps: true });

// ── Earned achievements per volunteer ─────────────────────────────────────────
const volunteerAchievementSchema = new mongoose.Schema({
  volunteerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  achievementId: { type: mongoose.Schema.Types.ObjectId, ref: 'Achievement', required: true },
  earnedAt:      { type: Date, default: Date.now },
  // Prevent duplicate grants
}, { timestamps: true });

volunteerAchievementSchema.index({ volunteerId: 1, achievementId: 1 }, { unique: true });

// ── Admin-configurable payment rates ─────────────────────────────────────────
const paymentConfigSchema = new mongoose.Schema({
  key:          { type: String, default: 'default', unique: true },
  baseAmount:   { type: Number, default: 20 },   // ₹20 base
  ratePerKm:    { type: Number, default: 5 },    // ₹5/km
  ratePerHour:  { type: Number, default: 20 },   // ₹20/hr
  maxHandling:  { type: Number, default: 30 },   // max ₹30 handling
  maxUrgencyBonus: { type: Number, default: 30 },// max ₹30 urgency
  // Points config
  pointsDelivery:       { type: Number, default: 50 },
  pointsOnTime:         { type: Number, default: 20 },
  pointsAccurateQty:    { type: Number, default: 15 },
  pointsSafeHandling:   { type: Number, default: 15 },
  pointsUrgent:         { type: Number, default: 20 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = {
  Achievement: mongoose.model('Achievement', achievementSchema),
  VolunteerAchievement: mongoose.model('VolunteerAchievement', volunteerAchievementSchema),
  PaymentConfig: mongoose.model('PaymentConfig', paymentConfigSchema),
};
