const mongoose = require('mongoose');

const PAYOUT_STATUSES = [
  'pending_verification', // delivery not yet confirmed
  'available',            // delivery confirmed, volunteer can request payout
  'payout_requested',     // volunteer submitted payout request
  'approved',             // admin approved, awaiting actual transfer
  'processing',           // payment being processed
  'paid',                 // actual payment confirmed with reference
  'rejected',             // admin rejected with reason
  'on_hold',              // under investigation
];

const paymentSchema = new mongoose.Schema({
  volunteerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  ngoId:         { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignmentId:  { type: mongoose.Schema.Types.ObjectId, ref: 'VolunteerAssignment', required: true, unique: true },
  donationId:    { type: mongoose.Schema.Types.ObjectId, ref: 'FoodDonation', required: true },

  // Breakdown (all in INR, calculated on backend)
  baseAmount:        { type: Number, default: 0 },
  distanceKm:        { type: Number, default: 0 },
  distanceAmount:    { type: Number, default: 0 },
  durationMinutes:   { type: Number, default: 0 },
  timeAmount:        { type: Number, default: 0 },
  handlingAllowance: { type: Number, default: 0 },
  urgencyBonus:      { type: Number, default: 0 },
  totalAmount:       { type: Number, default: 0 },

  // Rates snapshot at time of calculation (so future rate changes don't affect past payments)
  ratesSnapshot: {
    baseAmount:      Number,
    ratePerKm:       Number,
    ratePerHour:     Number,
    maxHandling:     Number,
    maxUrgencyBonus: Number,
  },

  status: { type: String, enum: PAYOUT_STATUSES, default: 'pending_verification' },

  // Payout request
  payoutRequestedAt: Date,
  payoutMethod:      { type: String, enum: ['upi', 'bank_transfer', 'cash'], default: 'upi' },
  payoutDetails:     { type: String }, // encrypted UPI ID or masked bank ref — never expose full details

  // Admin actions
  approvedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt:    Date,
  rejectedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rejectedAt:    Date,
  rejectionReason: String,
  holdReason:    String,

  // Actual payment confirmation
  paidAt:        Date,
  paymentRef:    String, // UPI transaction ID / bank ref
  paidBy:        { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

  // Partial compensation (for cancelled assignments)
  isPartialCompensation: { type: Boolean, default: false },
  partialReason: String,

  timeline: [{
    status:    String,
    timestamp: { type: Date, default: Date.now },
    actor:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note:      String,
  }],
}, { timestamps: true });

paymentSchema.index({ volunteerId: 1, status: 1 });
paymentSchema.index({ ngoId: 1, status: 1 });
paymentSchema.index({ status: 1 });

module.exports = mongoose.model('VolunteerPayment', paymentSchema);
module.exports.PAYOUT_STATUSES = PAYOUT_STATUSES;
