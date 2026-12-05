require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const FoodDonation = require('../models/FoodDonation');
const FoodRequirement = require('../models/FoodRequirement');
const DonationClaim = require('../models/DonationClaim');
const Notification = require('../models/Notification');
const VolunteerAssignment = require('../models/VolunteerAssignment');
const VolunteerPayment = require('../models/VolunteerPayment');
const PointsTransaction = require('../models/PointsTransaction');
const { VolunteerAchievement } = require('../models/VolunteerRewards');
const { AuditLog, FeedbackReport } = require('../models/AuditLog');
const { seedRewards } = require('./seedRewards');

const hash = (p) => bcrypt.hash(p, 12);

const seed = async () => {
  await connectDB();
  console.log('Clearing existing data...');
  await Promise.all([
    User, FoodDonation, FoodRequirement, DonationClaim, Notification,
    VolunteerAssignment, VolunteerPayment, PointsTransaction, VolunteerAchievement,
    AuditLog, FeedbackReport,
  ].map(M => M.deleteMany({})));

  console.log('Creating users...');
  const [adminPwd, donorPwd, ngoPwd, volPwd] = await Promise.all([hash('Admin@123'), hash('Donor@123'), hash('Ngo@1234'), hash('Vol@12345')]);

  const admin = await User.create({ name: 'Admin User', email: 'admin@sfr.local', passwordHash: adminPwd, role: 'admin', isActive: true, isEmailVerified: true });

  const donors = await User.insertMany([
    { name: 'Sunrise Bakery', email: 'sunrise@sfr.local', passwordHash: donorPwd, role: 'donor', location: { type: 'Point', coordinates: [77.5800, 12.9750], address: 'MG Road, Bengaluru' }, isActive: true, isEmailVerified: true },
    { name: 'Green Leaf Restaurant', email: 'greenleaf@sfr.local', passwordHash: donorPwd, role: 'donor', location: { type: 'Point', coordinates: [77.6100, 12.9600], address: 'Koramangala, Bengaluru' }, isActive: true, isEmailVerified: true },
    { name: 'City Supermart', email: 'supermart@sfr.local', passwordHash: donorPwd, role: 'donor', location: { type: 'Point', coordinates: [77.5700, 12.9800], address: 'Indiranagar, Bengaluru' }, isActive: true, isEmailVerified: true },
  ]);

  const ngos = await User.insertMany([
    {
      name: 'Asha Foundation', email: 'asha@sfr.local', passwordHash: ngoPwd, role: 'ngo', isActive: true, isEmailVerified: true,
      location: { type: 'Point', coordinates: [77.5900, 12.9700], address: 'Shivajinagar, Bengaluru' },
      orgProfile: { orgName: 'Asha Foundation', orgType: 'ngo', registrationNumber: 'NGO-2024-001', contactPerson: 'Priya Sharma', phone: '9876543210', verificationStatus: 'approved', verifiedAt: new Date() },
    },
    {
      name: 'Hope Community Trust', email: 'hope@sfr.local', passwordHash: ngoPwd, role: 'ngo', isActive: true, isEmailVerified: true,
      location: { type: 'Point', coordinates: [77.6200, 12.9500], address: 'HSR Layout, Bengaluru' },
      orgProfile: { orgName: 'Hope Community Trust', orgType: 'trust', registrationNumber: 'TR-2024-002', contactPerson: 'Ravi Kumar', phone: '9876543211', verificationStatus: 'pending' },
    },
  ]);

  const volunteers = await User.insertMany([
    {
      name: 'Arjun Nair', email: 'arjun@sfr.local', passwordHash: volPwd, role: 'volunteer', isActive: true, isEmailVerified: true,
      location: { type: 'Point', coordinates: [77.5950, 12.9720], address: 'Jayanagar, Bengaluru' },
      volunteerProfile: {
        phone: '9876543212', serviceArea: 'South Bengaluru', transportType: 'motorcycle', maxCapacityKg: 15,
        availability: ['weekday_morning', 'weekend_morning'], isAvailable: true,
        verificationStatus: 'approved', verifiedAt: new Date(), verifiedBy: admin._id,
      },
    },
    {
      name: 'Meera Reddy', email: 'meera@sfr.local', passwordHash: volPwd, role: 'volunteer', isActive: true, isEmailVerified: true,
      location: { type: 'Point', coordinates: [77.6050, 12.9650], address: 'BTM Layout, Bengaluru' },
      volunteerProfile: {
        phone: '9876543213', serviceArea: 'Central Bengaluru', transportType: 'car', maxCapacityKg: 30,
        availability: ['weekend_morning', 'weekend_afternoon'], isAvailable: true,
        verificationStatus: 'pending',
      },
    },
  ]);

  console.log('Creating donations...');
  const now = new Date();
  const donations = await FoodDonation.insertMany([
    {
      donorId: donors[0]._id, title: 'Fresh Bread and Pastries', description: 'End-of-day bakery items: loaves, croissants and muffins. Freshly baked this morning.',
      category: 'bakery', isVegetarian: true, quantity: 8, quantityUnit: 'kg', estimatedServings: 40,
      servingsCalculationNote: 'Estimated at ~200g per serving based on typical bakery portions.',
      availableFrom: now, availableUntil: new Date(now.getTime() + 6 * 3600000),
      pickupAddress: 'MG Road, Bengaluru', location: { type: 'Point', coordinates: [77.5800, 12.9750] },
      status: 'available', safetyChecklist: { isProperlyStored: true, isWithinSafeTemp: true, hasNoVisibleSpoilage: true, isOriginallyPackaged: false, allergenInfoProvided: true },
      allergenInfo: 'Contains gluten, dairy, eggs', timeline: [{ status: 'available', note: 'Listed by donor' }],
    },
    {
      donorId: donors[1]._id, title: 'Vegetable Biryani - 50 Portions', description: 'Freshly cooked vegetable biryani prepared for a cancelled event. Packed in food-grade containers.',
      category: 'cooked_meals', isVegetarian: true, quantity: 25, quantityUnit: 'kg', estimatedServings: 50,
      servingsCalculationNote: 'Packed in 500g portions, 50 containers.',
      availableFrom: now, availableUntil: new Date(now.getTime() + 4 * 3600000),
      pickupAddress: 'Koramangala, Bengaluru', location: { type: 'Point', coordinates: [77.6100, 12.9600] },
      status: 'available', safetyChecklist: { isProperlyStored: true, isWithinSafeTemp: true, hasNoVisibleSpoilage: true, isOriginallyPackaged: true, allergenInfoProvided: true },
      storageConditions: 'Keep warm, consume within 4 hours', timeline: [{ status: 'available', note: 'Listed by donor' }],
    },
    {
      donorId: donors[2]._id, title: 'Mixed Fruits - Surplus Stock', description: 'Apples, bananas and oranges approaching best-before date. Perfectly edible.',
      category: 'fruits', isVegetarian: true, quantity: 15, quantityUnit: 'kg', estimatedServings: 60,
      servingsCalculationNote: 'Estimated at ~250g per serving.',
      availableFrom: now, availableUntil: new Date(now.getTime() + 24 * 3600000),
      pickupAddress: 'Indiranagar, Bengaluru', location: { type: 'Point', coordinates: [77.5700, 12.9800] },
      status: 'available', safetyChecklist: { isProperlyStored: true, isWithinSafeTemp: true, hasNoVisibleSpoilage: true, isOriginallyPackaged: false, allergenInfoProvided: true },
      timeline: [{ status: 'available', note: 'Listed by donor' }],
    },
    {
      donorId: donors[1]._id, title: 'Chicken Curry - Event Surplus', description: 'Non-vegetarian curry from a corporate lunch event. Properly stored.',
      category: 'cooked_meals', isVegetarian: false, quantity: 10, quantityUnit: 'kg', estimatedServings: 20,
      availableFrom: now, availableUntil: new Date(now.getTime() + 6 * 3600000),
      pickupAddress: 'Koramangala, Bengaluru', location: { type: 'Point', coordinates: [77.6100, 12.9600] },
      status: 'claimed', safetyChecklist: { isProperlyStored: true, isWithinSafeTemp: true, hasNoVisibleSpoilage: true, isOriginallyPackaged: true, allergenInfoProvided: false },
      safetyFlagged: true, safetyFlagReason: 'Allergen information not provided',
      timeline: [{ status: 'available', note: 'Listed' }, { status: 'claimed', note: 'Claimed by NGO' }],
    },
    {
      donorId: donors[0]._id, title: 'Packaged Biscuits and Snacks', description: 'Sealed packaged goods with 2 weeks remaining shelf life.',
      category: 'packaged', isVegetarian: true, quantity: 20, quantityUnit: 'packets', estimatedServings: 80,
      availableFrom: now, availableUntil: new Date(now.getTime() + 48 * 3600000),
      safetyDeadline: new Date(now.getTime() + 14 * 24 * 3600000),
      pickupAddress: 'MG Road, Bengaluru', location: { type: 'Point', coordinates: [77.5800, 12.9750] },
      status: 'completed', safetyChecklist: { isProperlyStored: true, isWithinSafeTemp: true, hasNoVisibleSpoilage: true, isOriginallyPackaged: true, allergenInfoProvided: true },
      timeline: [{ status: 'available', note: 'Listed' }, { status: 'completed', note: 'Delivered' }],
    },
    {
      donorId: donors[2]._id, title: 'Rice and Dal - Canteen Surplus', description: 'Leftover rice and dal from office canteen. Freshly cooked, packed in containers.',
      category: 'cooked_meals', isVegetarian: true, quantity: 12, quantityUnit: 'kg', estimatedServings: 30,
      availableFrom: now, availableUntil: new Date(now.getTime() + 5 * 3600000),
      pickupAddress: 'Indiranagar, Bengaluru', location: { type: 'Point', coordinates: [77.5700, 12.9800] },
      status: 'claimed', safetyChecklist: { isProperlyStored: true, isWithinSafeTemp: true, hasNoVisibleSpoilage: true, isOriginallyPackaged: true, allergenInfoProvided: true },
      storageConditions: 'Consume within 3 hours', claimedQuantity: 12,
      timeline: [{ status: 'available', note: 'Listed' }, { status: 'claimed', note: 'Claimed by NGO' }],
    },
  ]);

  console.log('Creating requirements...');
  await FoodRequirement.insertMany([
    { ngoId: ngos[0]._id, title: 'Daily Meal Support - 50 Persons', categories: ['cooked_meals', 'bakery'], quantityNeeded: 25, quantityUnit: 'kg', servingsNeeded: 50, urgency: 'high', address: 'Shivajinagar, Bengaluru', location: { type: 'Point', coordinates: [77.5900, 12.9700] }, isActive: true, isVegetarianOnly: true },
    { ngoId: ngos[0]._id, title: 'Fruits for Children Program', categories: ['fruits', 'vegetables'], quantityNeeded: 10, quantityUnit: 'kg', urgency: 'medium', address: 'Shivajinagar, Bengaluru', location: { type: 'Point', coordinates: [77.5900, 12.9700] }, isActive: true },
    { ngoId: ngos[1]._id, title: 'Weekend Food Drive', categories: ['cooked_meals', 'packaged', 'bakery'], quantityNeeded: 30, quantityUnit: 'kg', urgency: 'critical', address: 'HSR Layout, Bengaluru', location: { type: 'Point', coordinates: [77.6200, 12.9500] }, isActive: true },
  ]);

  console.log('Creating a sample claim...');
  const sampleClaim = await DonationClaim.create({
    donationId: donations[3]._id, ngoId: ngos[0]._id, requestedQuantity: 10, status: 'approved',
    message: 'We can distribute this to our shelter residents today.',
    timeline: [{ status: 'pending', note: 'Claim submitted' }, { status: 'approved', note: 'Approved by donor' }],
    needsVolunteer: true,
  });
  await FoodDonation.findByIdAndUpdate(donations[3]._id, { claimedBy: sampleClaim._id, claimedQuantity: 10 });

  const sampleClaim2 = await DonationClaim.create({
    donationId: donations[5]._id, ngoId: ngos[1]._id, requestedQuantity: 12, status: 'approved',
    message: 'Needed urgently for our weekend food drive.',
    timeline: [{ status: 'pending', note: 'Claim submitted' }, { status: 'approved', note: 'Approved by donor' }],
    needsVolunteer: true,
  });
  await FoodDonation.findByIdAndUpdate(donations[5]._id, { claimedBy: sampleClaim2._id });

  console.log('Seeding achievements and payment config...');
  await seedRewards();

  console.log('\n✅ Seed complete. Demo credentials:');
  console.log('  Admin:                 admin@sfr.local     / Admin@123');
  console.log('  Donor:                 sunrise@sfr.local   / Donor@123');
  console.log('  Donor:                 greenleaf@sfr.local / Donor@123');
  console.log('  NGO (verified):        asha@sfr.local      / Ngo@1234');
  console.log('  NGO (pending):         hope@sfr.local      / Ngo@1234');
  console.log('  Volunteer (verified):  arjun@sfr.local     / Vol@12345');
  console.log('  Volunteer (pending):   meera@sfr.local     / Vol@12345');

  await mongoose.disconnect();
};

seed().catch(err => { console.error(err); process.exit(1); });
