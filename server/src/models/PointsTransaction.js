const mongoose = require('mongoose');

const POINT_REASONS = [
  'delivery_completed',
  'on_time_bonus',
  'accurate_quantity_bonus',
  'safe_handling_bonus',
  'urgent_delivery_bonus',
  'admin_adjustment',
  'achievement_bonus',
];

const pointsTransactionSchema = new mongoose.Schema({
  volunteerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignmentId:  { type: mongoose.Schema.Types.ObjectId, ref: 'VolunteerAssignment' },
  points:        { type: Number, required: true }, // positive = award, negative = deduction
  reason:        { type: String, enum: POINT_REASONS, required: true },
  description:   String,
  awardedBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // null = system
  // Prevent duplicate awards for same assignment+reason
  dedupKey:      { type: String, unique: true, sparse: true },
}, { timestamps: true });

pointsTransactionSchema.index({ volunteerId: 1, createdAt: -1 });

module.exports = mongoose.model('PointsTransaction', pointsTransactionSchema);
module.exports.POINT_REASONS = POINT_REASONS;
