const mongoose = require('mongoose');

const DONATION_STATUSES = [
  'draft', 'available', 'claim_requested', 'claimed',
  'volunteer_assigned', 'pickup_in_progress', 'picked_up',
  'delivered', 'completed', 'cancelled', 'expired', 'flagged',
  'delayed', 'reassignment_required'
];

const FOOD_CATEGORIES = ['cooked_meals', 'bakery', 'fruits', 'vegetables', 'packaged', 'beverages', 'other'];

const timelineEventSchema = new mongoose.Schema({
  status: String,
  timestamp: { type: Date, default: Date.now },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  note: String,
}, { _id: false });

const safetyChecklistSchema = new mongoose.Schema({
  isProperlyStored: { type: Boolean, default: false },
  isWithinSafeTemp: { type: Boolean, default: false },
  hasNoVisibleSpoilage: { type: Boolean, default: false },
  isOriginallyPackaged: { type: Boolean, default: false },
  allergenInfoProvided: { type: Boolean, default: false },
}, { _id: false });

const donationSchema = new mongoose.Schema({
  donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, maxlength: 1000 },
  category: { type: String, enum: FOOD_CATEGORIES, required: true },
  isVegetarian: { type: Boolean, default: true },
  quantity: { type: Number, required: true, min: 0.1 },
  quantityUnit: { type: String, enum: ['kg', 'litres', 'portions', 'packets', 'boxes', 'pieces'], default: 'kg' },
  estimatedServings: { type: Number, min: 1 },
  servingsCalculationNote: String,
  availableFrom: { type: Date, required: true },
  availableUntil: { type: Date, required: true },
  safetyDeadline: Date,
  storageConditions: String,
  allergenInfo: String,
  specialInstructions: String,
  images: [String],
  pickupAddress: { type: String, required: true },
  location: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], required: true }, // [lng, lat]
  },
  safetyChecklist: safetyChecklistSchema,
  safetyFlagged: { type: Boolean, default: false },
  safetyFlagReason: String,
  status: { type: String, enum: DONATION_STATUSES, default: 'draft' },
  claimedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'DonationClaim' },
  assignedVolunteer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  timeline: [timelineEventSchema],
  claimedQuantity: { type: Number, default: 0 },
  viewCount: { type: Number, default: 0 },
}, { timestamps: true });

donationSchema.index({ location: '2dsphere' });
donationSchema.index({ status: 1 });
donationSchema.index({ donorId: 1 });
donationSchema.index({ category: 1 });
donationSchema.index({ availableUntil: 1 });

donationSchema.virtual('remainingQuantity').get(function () {
  return this.quantity - this.claimedQuantity;
});

module.exports = mongoose.model('FoodDonation', donationSchema);
module.exports.DONATION_STATUSES = DONATION_STATUSES;
module.exports.FOOD_CATEGORIES = FOOD_CATEGORIES;
