const mongoose = require('mongoose');

const requirementSchema = new mongoose.Schema({
  ngoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, trim: true },
  categories: [{ type: String, enum: ['cooked_meals', 'bakery', 'fruits', 'vegetables', 'packaged', 'beverages', 'other'] }],
  quantityNeeded: { type: Number, required: true, min: 1 },
  quantityUnit: { type: String, default: 'kg' },
  servingsNeeded: Number,
  urgency: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
  neededBy: Date,
  notes: String,
  location: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: [Number],
  },
  address: String,
  isActive: { type: Boolean, default: true },
  isVegetarianOnly: { type: Boolean, default: false },
}, { timestamps: true });

requirementSchema.index({ ngoId: 1 });
requirementSchema.index({ location: '2dsphere' });
requirementSchema.index({ isActive: 1 });

module.exports = mongoose.model('FoodRequirement', requirementSchema);
