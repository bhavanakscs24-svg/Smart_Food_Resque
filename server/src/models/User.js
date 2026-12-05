const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const locationSchema = new mongoose.Schema({
  type: { type: String, enum: ['Point'], default: 'Point' },
  coordinates: { type: [Number], default: [0, 0] }, // [lng, lat]
  address: String,
  city: String,
  pincode: String,
}, { _id: false });

const orgProfileSchema = new mongoose.Schema({
  orgName: String,
  orgType: { type: String, enum: ['ngo', 'trust', 'community', 'other'] },
  registrationNumber: String,
  contactPerson: String,
  phone: String,
  website: String,
  verificationStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  verificationNotes: String,
  verifiedAt: Date,
}, { _id: false });

const volunteerProfileSchema = new mongoose.Schema({
  phone: String,
  serviceArea: String,
  transportType: { type: String, enum: ['walk', 'bicycle', 'motorcycle', 'car', 'van'], default: 'motorcycle' },
  maxCapacityKg: { type: Number, default: 10 },
  availability: [{ type: String, enum: ['weekday_morning', 'weekday_afternoon', 'weekday_evening', 'weekend_morning', 'weekend_afternoon', 'weekend_evening'] }],
  isAvailable: { type: Boolean, default: true },
  // Verification
  verificationStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  verificationNotes: String,
  verifiedAt: Date,
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // Stats
  completedDeliveries: { type: Number, default: 0 },
  cancelledDeliveries: { type: Number, default: 0 },
  totalEarnings: { type: Number, default: 0 },
  totalPaid: { type: Number, default: 0 },
  // Payout details (store only masked/reference — never full account numbers)
  payoutMethod: { type: String, enum: ['upi', 'bank_transfer', 'cash'], default: 'upi' },
  payoutHandle: String, // UPI ID or masked bank ref
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['donor', 'ngo', 'volunteer', 'admin'], required: true },
  avatar: String,
  location: locationSchema,
  orgProfile: orgProfileSchema,
  volunteerProfile: volunteerProfileSchema,
  impactScore: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  isEmailVerified: { type: Boolean, default: false },
  emailVerifyToken: String,
  emailVerifyExpiry: Date,
  lastLogin: Date,
  preferredLanguage: { type: String, enum: ['en', 'kn'], default: 'en' },
}, { timestamps: true });

userSchema.index({ location: '2dsphere' });
userSchema.index({ role: 1 });

userSchema.methods.comparePassword = async function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.emailVerifyToken;
  delete obj.emailVerifyExpiry;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
