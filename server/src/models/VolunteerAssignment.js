const mongoose = require('mongoose');

const ASSIGNMENT_STATUSES = ['assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'delivered', 'completed', 'cancelled'];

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
}, { timestamps: true });

assignmentSchema.index({ volunteerId: 1 });
assignmentSchema.index({ donationId: 1 });
assignmentSchema.index({ status: 1 });

module.exports = mongoose.model('VolunteerAssignment', assignmentSchema);
