const mongoose = require('mongoose');

const CLAIM_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'];

const claimSchema = new mongoose.Schema({
  donationId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodDonation', required: true },
  ngoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  requestedQuantity: { type: Number, required: true, min: 0.1 },
  status: { type: String, enum: CLAIM_STATUSES, default: 'pending' },
  message: { type: String, maxlength: 500 },
  rejectionReason: String,
  timeline: [{
    status: String,
    timestamp: { type: Date, default: Date.now },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: String,
  }],
  needsVolunteer: { type: Boolean, default: false },
  preferredPickupTime: Date,
}, { timestamps: true });

claimSchema.index({ donationId: 1 });
claimSchema.index({ ngoId: 1 });
claimSchema.index({ status: 1 });

module.exports = mongoose.model('DonationClaim', claimSchema);
