const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

process.env.MONGO_URI = 'mongodb://localhost:27017/sfr_test';
process.env.JWT_SECRET = 'test_secret_key_for_jest';
process.env.JWT_EXPIRES_IN = '1h';
process.env.NODE_ENV = 'test';
process.env.COOKIE_SECRET = 'test_cookie_secret';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
process.env.EMAIL_ENABLED = 'false';

const app = require('../src/index');
const User = require('../src/models/User');
const FoodDonation = require('../src/models/FoodDonation');
const FoodRequirement = require('../src/models/FoodRequirement');
const DonationClaim = require('../src/models/DonationClaim');
const VolunteerAssignment = require('../src/models/VolunteerAssignment');
const VolunteerPayment = require('../src/models/VolunteerPayment');
const PointsTransaction = require('../src/models/PointsTransaction');
const Notification = require('../src/models/Notification');
const { seedRewards } = require('../src/utils/seedRewards');
const { runDelayCheck } = require('../src/jobs/delayChecker');
const { runExpiryCheck } = require('../src/jobs/expiryChecker');
const { scoreMatch } = require('../src/services/matchingService');
const { extractNgo, extractVolunteer, extractTitle } = require('../src/services/notificationService');

let adminToken, donorToken, donor2Token, ngoToken, ngo2Token, volToken, vol2Token;
let donorId, ngoId, ngo2Id, volId, vol2Id;
let donationId, claimId, assignmentId, paymentId;

const authHeader = (token) => ({ Authorization: `Bearer ${token}` });

const registerAndVerify = async ({ name, email, password, role, orgProfile, volunteerProfile }) => {
  const reg = await request(app).post('/api/auth/register').send({
    name, email, password, role, orgProfile, volunteerProfile,
  });
  expect(reg.status).toBe(201);
  expect(reg.body.token).toBeUndefined();
  expect(reg.body.user.emailVerifyToken).toBeUndefined();
  expect(reg.body.user.passwordHash).toBeUndefined();

  // Blocked before email verification
  const blocked = await request(app).post('/api/auth/login').send({ email, password });
  expect(blocked.status).toBe(403);
  expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');

  // Verify email using stored token
  const doc = await User.findOne({ email });
  const ver = await request(app).get('/api/auth/verify-email').query({ token: doc.emailVerifyToken });
  expect(ver.status).toBe(200);

  // Login succeeds after verification
  const login = await request(app).post('/api/auth/login').send({ email, password });
  expect(login.status).toBe(200);
  expect(login.body.token).toBeTruthy();

  return { user: reg.body.user, token: login.body.token, cookie: login.headers['set-cookie'] };
};

jest.setTimeout(30000);

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await seedRewards();

  // Create admin directly (admin cannot self-register)
  const adminPwd = await bcrypt.hash('Admin@123', 10);
  await User.create({
    name: 'Test Admin', email: 'admin@test.com', passwordHash: adminPwd,
    role: 'admin', isActive: true, isEmailVerified: true,
  });
  const adminLogin = await request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: 'Admin@123' });
  expect(adminLogin.status).toBe(200);
  adminToken = adminLogin.body.token;
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

// ─── AUTH & SECURITY ─────────────────────────────────────────────────────────

describe('Auth, Email Verification & Security Hardening', () => {
  test('registers and verifies donor, NGOs, and volunteers while blocking mass assignment', async () => {
    const d1 = await registerAndVerify({ name: 'Test Donor', email: 'donor@test.com', password: 'Donor@1234', role: 'donor' });
    donorId = d1.user._id;
    donorToken = d1.token;

    const d2 = await registerAndVerify({ name: 'Donor Two', email: 'donor2@test.com', password: 'Donor@1234', role: 'donor' });
    donor2Token = d2.token;

    const n1 = await registerAndVerify({
      name: 'Asha Foundation', email: 'ngo@test.com', password: 'Ngo@12345', role: 'ngo',
      orgProfile: { orgName: 'Asha Foundation', verificationStatus: 'approved' }, // tampered
    });
    expect(n1.user.orgProfile.verificationStatus).toBe('pending');
    ngoId = n1.user._id;
    ngoToken = n1.token;

    const n2 = await registerAndVerify({
      name: 'Hope Community Trust', email: 'ngo2@test.com', password: 'Ngo@12345', role: 'ngo',
      orgProfile: { orgName: 'Hope Community Trust' },
    });
    ngo2Id = n2.user._id;
    ngo2Token = n2.token;

    const v1 = await registerAndVerify({
      name: 'Arjun Nair', email: 'vol@test.com', password: 'Vol@12345', role: 'volunteer',
      volunteerProfile: { phone: '9876543210', verificationStatus: 'approved', totalEarnings: 9999 }, // tampered
    });
    expect(v1.user.volunteerProfile.verificationStatus).toBe('pending');
    expect(v1.user.volunteerProfile.totalEarnings).toBe(0);
    volId = v1.user._id;
    volToken = v1.token;

    const v2 = await registerAndVerify({
      name: 'Meera Reddy', email: 'vol2@test.com', password: 'Vol@12345', role: 'volunteer',
      volunteerProfile: { phone: '9876543211' },
    });
    vol2Id = v2.user._id;
    vol2Token = v2.token;

    // Set coordinates for distance calculation
    await User.findByIdAndUpdate(ngoId, { location: { type: 'Point', coordinates: [77.605, 12.975], address: 'Bengaluru' } });
  });

  test('rejects duplicate email, weak password, invalid role, and profile self-escalation', async () => {
    const dup = await request(app).post('/api/auth/register').send({ name: 'Dup', email: 'donor@test.com', password: 'Donor@1234', role: 'donor' });
    expect(dup.status).toBe(409);

    const weak = await request(app).post('/api/auth/register').send({ name: 'Weak', email: 'weak@test.com', password: '12345', role: 'donor' });
    expect(weak.status).toBe(400);

    const badRole = await request(app).post('/api/auth/register').send({ name: 'AdminTry', email: 'adm@test.com', password: 'Admin@1234', role: 'admin' });
    expect(badRole.status).toBe(400);

    const escalate = await request(app).patch('/api/auth/profile').set(authHeader(volToken)).send({
      volunteerProfile: { phone: '9000000000', verificationStatus: 'approved', totalEarnings: 5000 },
    });
    expect(escalate.status).toBe(200);
    expect(escalate.body.user.volunteerProfile.phone).toBe('9000000000');
    expect(escalate.body.user.volunteerProfile.verificationStatus).toBe('pending');
    expect(escalate.body.user.volunteerProfile.totalEarnings).toBe(0);

    const weakPwd = await request(app).patch('/api/auth/change-password').set(authHeader(volToken)).send({
      currentPassword: 'Vol@12345', newPassword: 'weakpassword',
    });
    expect(weakPwd.status).toBe(400);
  });

  test('returns current user on /me and rejects unauthenticated requests', async () => {
    const ok = await request(app).get('/api/auth/me').set(authHeader(donorToken));
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe('donor@test.com');

    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);
  });
});

// ─── DONATIONS & VERIFICATION GATING ─────────────────────────────────────────

describe('Donations, Verification Gating & Multi-Claim Consistency', () => {
  test('donor creates donation, validates dates, blocks mass assignment, and handles CastError', async () => {
    const past = await request(app).post('/api/donations').set(authHeader(donorToken))
      .field('title', 'Past').field('category', 'bakery').field('quantity', '5')
      .field('availableFrom', new Date(Date.now() - 7200000).toISOString())
      .field('availableUntil', new Date(Date.now() - 3600000).toISOString())
      .field('pickupAddress', 'Test Street')
      .field('location', JSON.stringify({ type: 'Point', coordinates: [77.59, 12.97] }));
    expect(past.status).toBe(400);

    const created = await request(app).post('/api/donations').set(authHeader(donorToken))
      .field('title', 'Test Bread Loaves').field('category', 'bakery').field('quantity', '10').field('quantityUnit', 'kg')
      .field('availableFrom', new Date().toISOString())
      .field('availableUntil', new Date(Date.now() + 6 * 3600000).toISOString())
      .field('pickupAddress', 'MG Road, Bengaluru')
      .field('status', 'available')
      .field('claimedQuantity', '99')
      .field('safetyChecklist', JSON.stringify({ isProperlyStored: true, isWithinSafeTemp: true, hasNoVisibleSpoilage: true, isOriginallyPackaged: true, allergenInfoProvided: true }))
      .field('location', JSON.stringify({ type: 'Point', coordinates: [77.59, 12.97] }));
    expect(created.status).toBe(201);
    expect(created.body.donation.status).toBe('available');
    expect(created.body.donation.claimedQuantity).toBe(0);
    donationId = created.body.donation._id;

    // Invalid ObjectId returns 400
    const badId = await request(app).get('/api/donations/not-an-object-id');
    expect(badId.status).toBe(400);

    // NGO cannot create donation
    const ngoCreate = await request(app).post('/api/donations').set(authHeader(ngoToken)).send({ title: 'No' });
    expect(ngoCreate.status).toBe(403);
  });

  test('blocks unverified NGO from claiming, then allows after admin approval', async () => {
    const blocked = await request(app).post('/api/claims').set(authHeader(ngoToken)).send({
      donationId, requestedQuantity: 5, deliveryType: 'volunteer',
    });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('NGO_NOT_VERIFIED');

    // Admin approves both NGOs
    const approve1 = await request(app).patch(`/api/admin/verifications/${ngoId}`).set(authHeader(adminToken)).send({ decision: 'approved', notes: 'Verified' });
    expect(approve1.status).toBe(200);
    const approve2 = await request(app).patch(`/api/admin/verifications/${ngo2Id}`).set(authHeader(adminToken)).send({ decision: 'approved' });
    expect(approve2.status).toBe(200);

    // Competing claims -> approving claim 1 auto-rejects claim 2
    const c1 = await request(app).post('/api/claims').set(authHeader(ngoToken)).send({
      donationId, requestedQuantity: 5, deliveryType: 'volunteer', message: 'For shelter',
    });
    expect(c1.status).toBe(201);
    claimId = c1.body.claim._id;

    const c2 = await request(app).post('/api/claims').set(authHeader(ngo2Token)).send({
      donationId, requestedQuantity: 5, deliveryType: 'volunteer',
    });
    expect(c2.status).toBe(201);

    const dup = await request(app).post('/api/claims').set(authHeader(ngoToken)).send({ donationId, requestedQuantity: 1 });
    expect(dup.status).toBe(409);

    const approveClaim = await request(app).patch(`/api/claims/${claimId}/respond`).set(authHeader(donorToken)).send({ action: 'approve' });
    expect(approveClaim.status).toBe(200);

    const c2Doc = await DonationClaim.findById(c2.body.claim._id);
    expect(c2Doc.status).toBe('rejected');
  });

  test('completes direct self_pickup claim via PATCH /api/claims/:id/complete', async () => {
    const d = await FoodDonation.create({
      donorId, title: 'Direct Pickup Fruit', category: 'fruits', quantity: 5,
      availableFrom: new Date(), availableUntil: new Date(Date.now() + 4 * 3600000),
      pickupAddress: 'Indiranagar', location: { type: 'Point', coordinates: [77.59, 12.97] }, status: 'available',
    });
    const c = await request(app).post('/api/claims').set(authHeader(ngoToken)).send({
      donationId: d._id, requestedQuantity: 5, deliveryType: 'self_pickup',
    });
    await request(app).patch(`/api/claims/${c.body.claim._id}/respond`).set(authHeader(donorToken)).send({ action: 'approve' });
    const done = await request(app).patch(`/api/claims/${c.body.claim._id}/complete`).set(authHeader(ngoToken));
    expect(done.status).toBe(200);
    expect(done.body.claim.status).toBe('completed');
    expect(done.body.donation.status).toBe('completed');
  });
});

// ─── VOLUNTEER DELIVERY, PROOF, REWARDS & PAYOUTS ────────────────────────────

describe('Volunteer Delivery, QR/OTP Security, Proof, Rewards & Payouts', () => {
  test('blocks unverified volunteer, allows after admin verification, and enforces QR IDOR', async () => {
    const blocked = await request(app).post('/api/volunteers/tasks/accept').set(authHeader(volToken)).send({ donationId });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('VOLUNTEER_NOT_VERIFIED');

    // Admin lists pending volunteers & approves both
    const pend = await request(app).get('/api/admin/volunteers/pending').set(authHeader(adminToken));
    expect(pend.status).toBe(200);
    expect(pend.body.volunteers.length).toBeGreaterThanOrEqual(2);

    const vApp1 = await request(app).patch(`/api/admin/volunteers/${volId}/verify`).set(authHeader(adminToken)).send({ decision: 'approved' });
    expect(vApp1.status).toBe(200);
    await request(app).patch(`/api/admin/volunteers/${vol2Id}/verify`).set(authHeader(adminToken)).send({ decision: 'approved' });

    // Volunteer accepts task
    const accepted = await request(app).post('/api/volunteers/tasks/accept').set(authHeader(volToken)).send({ donationId });
    expect(accepted.status).toBe(201);
    assignmentId = accepted.body.assignment._id;

    // QR IDOR: Donor 2 cannot view Donor 1's QR
    const idor = await request(app).get(`/api/volunteers/assignments/${assignmentId}/qr`).set(authHeader(donor2Token));
    expect(idor.status).toBe(403);

    // Volunteer fetches QR & Donor 1 verifies pickup
    const qr = await request(app).get(`/api/volunteers/assignments/${assignmentId}/qr`).set(authHeader(volToken));
    expect(qr.status).toBe(200);
    const pickup = await request(app).post(`/api/volunteers/assignments/${assignmentId}/donor-verify-pickup`).set(authHeader(donorToken)).send({ token: qr.body.token });
    expect(pickup.status).toBe(200);

    // Volunteer updates GPS & NGO tracks via assignmentId
    const gps = await request(app).post(`/api/volunteers/assignments/${assignmentId}/update-location`).set(authHeader(volToken)).send({ lat: 12.972, lng: 77.595 });
    expect(gps.status).toBe(200);
    const track = await request(app).get(`/api/volunteers/assignments/${assignmentId}/track`).set(authHeader(ngoToken));
    expect(track.status).toBe(200);
    expect(track.body.volunteerLocation.lat).toBe(12.972);
  });

  test('verifies delivery OTP, unlocks earnings & points, accepts proof, and processes admin payout', async () => {
    const myClaims = await request(app).get('/api/claims/my').set(authHeader(ngoToken));
    const targetClaim = myClaims.body.claims.find(c => c._id === claimId);
    expect(targetClaim.assignmentId).toBe(assignmentId);
    expect(targetClaim.deliveryCode).toMatch(/^\d{6}$/);

    // Wrong OTP increments failedDeliveryAttempts
    const badOtp = await request(app).post(`/api/volunteers/assignments/${assignmentId}/verify-delivery`).set(authHeader(volToken)).send({ code: '000000' });
    expect(badOtp.status).toBe(400);

    // Valid OTP completes delivery, claim, payment, points & First Delivery achievement
    const deliv = await request(app).post(`/api/volunteers/assignments/${assignmentId}/verify-delivery`).set(authHeader(volToken)).send({ code: targetClaim.deliveryCode });
    expect(deliv.status).toBe(200);
    expect(deliv.body.pointsAwarded).toBeGreaterThan(0);
    expect(deliv.body.payment.totalAmount).toBeGreaterThan(0);
    paymentId = deliv.body.payment._id;

    const claimDoc = await DonationClaim.findById(claimId);
    expect(claimDoc.status).toBe('completed');

    // Submit delivery proof -> awards accurate_quantity_bonus
    const proof = await request(app).post(`/api/volunteers/assignments/${assignmentId}/proof`).set(authHeader(volToken))
      .field('quantityReceived', '5')
      .field('ngoRepName', 'Priya Sharma')
      .field('foodConditionOk', 'true')
      .field('deliveryLat', '12.975')
      .field('deliveryLng', '77.605');
    expect(proof.status).toBe(200);
    expect(proof.body.bonusPoints).toBeGreaterThan(0);

    // Volunteer checks earnings, points, achievements & requests payout
    const earnRes = await request(app).get('/api/volunteers/earnings').set(authHeader(volToken));
    expect(earnRes.status).toBe(200);
    expect(earnRes.body.payments.length).toBe(1);

    const achRes = await request(app).get('/api/volunteers/achievements').set(authHeader(volToken));
    expect(achRes.status).toBe(200);
    expect(achRes.body.achievements.some(a => a.key === 'first_delivery' && a.isEarned)).toBe(true);

    const reqPay = await request(app).post(`/api/volunteers/earnings/${paymentId}/request-payout`).set(authHeader(volToken)).send({
      payoutMethod: 'upi', payoutHandle: 'arjun@upi',
    });
    expect(reqPay.status).toBe(200);
    expect(reqPay.body.payment.status).toBe('payout_requested');

    // Admin approves payout (admin does NOT pay; NGO pays the volunteer)
    const appPay = await request(app).patch(`/api/admin/payouts/${paymentId}/approve`).set(authHeader(adminToken));
    expect(appPay.status).toBe(200);

    const adminPayBlocked = await request(app).patch(`/api/admin/payouts/${paymentId}/mark-paid`).set(authHeader(adminToken)).send({
      paymentRef: 'ADMIN_SHOULD_FAIL',
    });
    expect(adminPayBlocked.status).toBe(403);

    const ngoListPay = await request(app).get('/api/volunteers/ngo/payouts').set(authHeader(ngoToken));
    expect(ngoListPay.status).toBe(200);
    expect(ngoListPay.body.payments.length).toBe(1);

    const paidPay = await request(app).patch(`/api/volunteers/ngo/payouts/${paymentId}/mark-paid`).set(authHeader(ngoToken)).send({
      paymentRef: 'UTR999888777', payoutMethod: 'upi', note: 'Settled by NGO via UPI',
    });
    expect(paidPay.status).toBe(200);
    expect(paidPay.body.payment.status).toBe('paid');

    // Multiple admin points adjustments succeed (verifies sparse dedupKey fix!)
    const adj1 = await request(app).post(`/api/admin/volunteers/${volId}/points`).set(authHeader(adminToken)).send({ points: 10, reason: 'Bonus 1' });
    const adj2 = await request(app).post(`/api/admin/volunteers/${volId}/points`).set(authHeader(adminToken)).send({ points: 15, reason: 'Bonus 2' });
    expect(adj1.status).toBe(200);
    expect(adj2.status).toBe(200);
    expect(adj1.body.transaction).toBeTruthy();
    expect(adj2.body.transaction).toBeTruthy();
  });
});

// ─── DELAY CHECKER, EXPIRY CHECKER, REASSIGNMENT & RBAC ──────────────────────

describe('Background Jobs, Reassignment, Matching & Notifications', () => {
  test('delayChecker flags overdue pickup, escalates to reassignment_required, and admin reassigns', async () => {
    const d = await FoodDonation.create({
      donorId, title: 'Delayed Curry', category: 'cooked_meals', quantity: 8,
      availableFrom: new Date(Date.now() - 4 * 3600000), availableUntil: new Date(Date.now() + 8 * 3600000),
      pickupAddress: 'Koramangala', location: { type: 'Point', coordinates: [77.61, 12.96] }, status: 'volunteer_assigned',
      assignedVolunteer: volId,
    });
    const c = await DonationClaim.create({ donationId: d._id, ngoId, requestedQuantity: 8, status: 'approved', needsVolunteer: true });
    const a = await VolunteerAssignment.create({
      donationId: d._id, claimId: c._id, volunteerId: volId, status: 'assigned',
      pickupQrToken: 'old-token', pickupTokenExpiry: new Date(Date.now() + 3600000),
    });
    // Backdate createdAt > 2h ago
    await VolunteerAssignment.collection.updateOne({ _id: a._id }, { $set: { createdAt: new Date(Date.now() - 3 * 3600000) } });

    const r1 = await runDelayCheck();
    expect(r1.flagged).toBeGreaterThanOrEqual(1);
    const aDelayed = await VolunteerAssignment.findById(a._id);
    expect(aDelayed.status).toBe('delayed');

    // Backdate delayed timeline event > 2h ago -> escalates to reassignment_required!
    const delayedIdx = aDelayed.timeline.findIndex(t => t.status === 'delayed');
    aDelayed.timeline[delayedIdx].timestamp = new Date(Date.now() - 3 * 3600000);
    await aDelayed.save();

    const r2 = await runDelayCheck();
    expect(r2.flagged).toBeGreaterThanOrEqual(1);
    const aEsc = await VolunteerAssignment.findById(a._id);
    expect(aEsc.status).toBe('reassignment_required');

    // Admin reassigns to vol2
    const reassign = await request(app).patch(`/api/admin/assignments/${a._id}/reassign`).set(authHeader(adminToken)).send({ volunteerId: vol2Id });
    expect(reassign.status).toBe(200);
    expect(reassign.body.assignment.status).toBe('assigned');
    expect(reassign.body.assignment.volunteerId).toBe(vol2Id);
  });

  test('expiryChecker expires overdue donations and cancels pending claims', async () => {
    const d = await FoodDonation.create({
      donorId, title: 'Overdue Salad', category: 'vegetables', quantity: 4,
      availableFrom: new Date(Date.now() - 5 * 3600000), availableUntil: new Date(Date.now() - 60000),
      pickupAddress: 'MG Road', location: { type: 'Point', coordinates: [77.59, 12.97] }, status: 'claim_requested', claimedQuantity: 4,
    });
    const c = await DonationClaim.create({ donationId: d._id, ngoId, requestedQuantity: 4, status: 'pending' });

    const res = await runExpiryCheck();
    expect(res.expired).toBeGreaterThanOrEqual(1);
    const dAfter = await FoodDonation.findById(d._id);
    const cAfter = await DonationClaim.findById(c._id);
    expect(dAfter.status).toBe('expired');
    expect(cAfter.status).toBe('cancelled');
  });

  test('matching engine scores category, vegetarian penalty, urgency, and multi-requirement matching', async () => {
    const donation = { category: 'bakery', quantity: 10, claimedQuantity: 0, isVegetarian: true, availableUntil: new Date(Date.now() + 5 * 3600000), location: { coordinates: [77.59, 12.97] } };
    const requirement = { categories: ['bakery'], quantityNeeded: 8, urgency: 'high', isVegetarianOnly: false };
    expect(scoreMatch(donation, requirement, [77.59, 12.97]).score).toBeGreaterThan(50);

    const nonVeg = { ...donation, isVegetarian: false };
    expect(scoreMatch(nonVeg, { ...requirement, isVegetarianOnly: true }, [77.59, 12.97]).score).toBe(0);

    await FoodRequirement.create({ ngoId, title: 'Bakery Requirement', categories: ['bakery'], quantityNeeded: 5, urgency: 'critical', isActive: true });
    await FoodDonation.create({
      donorId, title: 'Fresh Croissants', category: 'bakery', quantity: 10, isVegetarian: true,
      availableFrom: new Date(), availableUntil: new Date(Date.now() + 3 * 3600000),
      pickupAddress: 'MG Road', location: { type: 'Point', coordinates: [77.59, 12.97] }, status: 'available',
    });
    const matches = await request(app).get('/api/matching/for-ngo').set(authHeader(ngoToken));
    expect(matches.status).toBe(200);
    expect(matches.body.matches[0].matchedRequirement?.title).toBe('Bakery Requirement');
  });

  test('RBAC, notifications, and email extraction helpers work properly', async () => {
    expect((await request(app).get('/api/admin/users').set(authHeader(volToken))).status).toBe(403);
    expect((await request(app).get('/api/admin/users').set(authHeader(ngoToken))).status).toBe(403);
    expect((await request(app).get('/api/volunteers/tasks').set(authHeader(donorToken))).status).toBe(403);

    const notifs = await request(app).get('/api/notifications').set(authHeader(donorToken));
    expect(notifs.status).toBe(200);
    expect(Array.isArray(notifs.body.notifications)).toBe(true);

    expect(extractNgo('Asha Foundation has requested your donation "Bread"')).toBe('Asha Foundation');
    expect(extractNgo('Hope Community Trust has requested your donation "Rice"')).toBe('Hope Community Trust');
    expect(extractVolunteer('Arjun Nair will pick up your donation "Bread"')).toBe('Arjun Nair');
    expect(extractTitle('Your donation "Bread" has been picked up.')).toBe('Bread');
  });
});
