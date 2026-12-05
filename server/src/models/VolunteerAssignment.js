const mongoose = require('mongoose');

const ASSIGNMENT_STATUSES = [
  'assigned', 'accepted', 'pickup_in_progress', 'picked_up',
  'in_transit', 'delivered', 'completed', 'cancelled',
  'delayed', 'reassignment_required', 'delivery_failed', 'under_review'
];

const assignmentSchema = new mongoose.Schema({
  donationId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodDonation', required: true },
  claimId: { type: mongoose.Schema.Types.ObjectId, ref: 'DonationClaim', required: true },
  volunteerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ASSIGNMENT_STATUSES, default: 'assigned' },
  pickupQrToken: String,
  pickupTokenExpiry: Date,
  pickupVerifiedAt: Date,
  deliveryCode: String,
  deliveryCodeExpiry: Date,
  deliveryVerifiedAt: Date,
  pickupNotes: String,
  deliveryNotes: String,
  timeline: [{
    status: String,
    timestamp: { type: Date, default: Date.now },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: String,
  }],
  failedVerificationAttempts: { type: Number, default: 0 },
  failedDeliveryAttempts: { type: Number, default: 0 },
  // Live tracking
  volunteerLocation: { lat: Number, lng: Number },
  locationUpdatedAt: Date,
  // Delivery metrics (used for payment calculation)
  distanceKm: { type: Number, default: 0 },
  durationMinutes: { type: Number, default: 0 },
  isUrgent: { type: Boolean, default: false },
  urgencyBonusApproved: { type: Boolean, default: false },
  // Quantity tracking
  quantityDispatched: Number,
  quantityReceived: Number,
  foodConditionOk: { type: Boolean, default: true },
  // Proof of delivery
  proofPhoto: String,
  deliveryGps: { lat: Number, lng: Number },
  deliveryNgoConfirmedBy: String,
  // Payment reference (populated after payment record created)
  paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'VolunteerPayment' },
  // Legacy simple fee fields (kept for backward compat)
  volunteerFee: { type: Number, default: 0 },
  feeStatus: { type: String, enum: ['none', 'pending', 'paid'], default: 'none' },
  feePaidAt: Date,
  feeNote: String,
}, { timestamps: true });

assignmentSchema.index({ volunteerId: 1 });
assignmentSchema.index({ donationId: 1, createdAt: -1 });
assignmentSchema.index({ status: 1 });
assignmentSchema.index(
  { donationId: 1 },
  {
    name: 'unique_active_donation_assignment',
    unique: true,
    partialFilterExpression: {
      status: { $in: ['assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delayed'] },
    },
  }
);

module.exports = mongoose.model('VolunteerAssignment', assignmentSchema);
