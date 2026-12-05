const FoodDonation = require('../models/FoodDonation');
const { AuditLog } = require('../models/AuditLog');
const notificationService = require('../services/notificationService');

const ALLOWED_TRANSITIONS = {
  draft: ['available', 'cancelled'],
  available: ['claim_requested', 'cancelled', 'expired'],
  claim_requested: ['claimed', 'available', 'cancelled'],
  claimed: ['volunteer_assigned', 'pickup_in_progress', 'cancelled'],
  volunteer_assigned: ['pickup_in_progress', 'delayed', 'reassignment_required'],
  pickup_in_progress: ['picked_up', 'delayed'],
  picked_up: ['delivered', 'delayed'],
  delivered: ['completed'],
  delayed: ['volunteer_assigned', 'reassignment_required', 'cancelled'],
  reassignment_required: ['volunteer_assigned', 'cancelled'],
  completed: [],
  cancelled: [],
  expired: [],
  flagged: ['available', 'cancelled'],
};

const canTransition = (from, to) => ALLOWED_TRANSITIONS[from]?.includes(to);

exports.create = async (req, res, next) => {
  try {
    const data = { ...req.body, donorId: req.user._id };
    if (req.files?.length) data.images = req.files.map(f => `/uploads/${f.filename}`);

    // Parse JSON strings sent from multipart/form-data
    if (typeof data.safetyChecklist === 'string') data.safetyChecklist = JSON.parse(data.safetyChecklist);
    if (typeof data.location === 'string') data.location = JSON.parse(data.location);

    // Auto-flag if safety checklist is incomplete
    const checklist = data.safetyChecklist || {};
    const criticalFields = ['isProperlyStored', 'isWithinSafeTemp', 'hasNoVisibleSpoilage'];
    const missingCritical = criticalFields.some(f => !checklist[f]);
    if (missingCritical) { data.safetyFlagged = true; data.safetyFlagReason = 'Incomplete safety checklist'; }

    data.timeline = [{ status: data.status || 'draft', actor: req.user._id, note: 'Donation created' }];

    const donation = await FoodDonation.create(data);
    await AuditLog.create({ actor: req.user._id, actorRole: 'donor', action: 'donation_created', entityType: 'donation', entityId: donation._id });

    res.status(201).json({ success: true, donation });
  } catch (err) { next(err); }
};

exports.list = async (req, res, next) => {
  try {
    const { status, category, lat, lng, radius = 20, page = 1, limit = 12, search, vegetarian } = req.query;
    const filter = {};

    if (status) filter.status = status;
    else filter.status = { $in: ['available', 'claim_requested'] };

    if (category) filter.category = category;
    if (vegetarian === 'true') filter.isVegetarian = true;
    if (search) filter.title = { $regex: search, $options: 'i' };

    // Geospatial filter — use $geoWithin so it works alongside other indexed fields
    if (lat && lng) {
      const radiusRad = parseFloat(radius) / 6371; // km to radians
      filter.location = {
        $geoWithin: { $centerSphere: [[parseFloat(lng), parseFloat(lat)], radiusRad] },
      };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [donations, total] = await Promise.all([
      FoodDonation.find(filter).populate('donorId', 'name location').sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      FoodDonation.countDocuments(filter),
    ]);

    res.json({ success: true, donations, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const donation = await FoodDonation.findById(req.params.id)
      .populate('donorId', 'name email location')
      .populate('assignedVolunteer', 'name volunteerProfile');
    if (!donation) return res.status(404).json({ success: false, message: 'Donation not found' });

    // Increment view count (non-blocking)
    FoodDonation.findByIdAndUpdate(req.params.id, { $inc: { viewCount: 1 } }).exec();

    res.json({ success: true, donation });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const donation = await FoodDonation.findById(req.params.id);
    if (!donation) return res.status(404).json({ success: false, message: 'Donation not found' });

    const isOwner = donation.donorId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) return res.status(403).json({ success: false, message: 'Not authorized' });

    const EDIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
    const withinEditWindow = (Date.now() - new Date(donation.createdAt).getTime()) < EDIT_WINDOW_MS;
    const editableStatus = ['draft', 'available'].includes(donation.status);
    if (!editableStatus && !withinEditWindow && !isAdmin) {
      return res.status(400).json({ success: false, message: 'Cannot edit donation in current status' });
    }

    const allowed = ['title', 'description', 'category', 'isVegetarian', 'quantity', 'quantityUnit',
      'estimatedServings', 'availableFrom', 'availableUntil', 'safetyDeadline', 'storageConditions',
      'allergenInfo', 'specialInstructions', 'pickupAddress', 'location', 'safetyChecklist', 'status'];
    allowed.forEach(k => { if (req.body[k] !== undefined) donation[k] = req.body[k]; });

    if (req.files?.length) donation.images = [...(donation.images || []), ...req.files.map(f => `/uploads/${f.filename}`)];

    await donation.save();
    res.json({ success: true, donation });
  } catch (err) { next(err); }
};

exports.changeStatus = async (req, res, next) => {
  try {
    const { status, note } = req.body;
    const donation = await FoodDonation.findById(req.params.id);
    if (!donation) return res.status(404).json({ success: false, message: 'Donation not found' });

    const isOwner = donation.donorId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) return res.status(403).json({ success: false, message: 'Not authorized' });
    if (!canTransition(donation.status, status)) {
      return res.status(400).json({ success: false, message: `Cannot transition from ${donation.status} to ${status}` });
    }

    donation.status = status;
    donation.timeline.push({ status, actor: req.user._id, note: note || `Status changed to ${status}` });
    await donation.save();

    await AuditLog.create({ actor: req.user._id, actorRole: req.user.role, action: `donation_status_${status}`, entityType: 'donation', entityId: donation._id });

    if (status === 'cancelled') {
      await notificationService.create(donation.donorId, 'donation_cancelled', 'Donation Cancelled', `Your donation "${donation.title}" has been cancelled.`, 'donation', donation._id);
    }

    res.json({ success: true, donation });
  } catch (err) { next(err); }
};

exports.myDonations = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    const filter = { donorId: req.user._id };
    if (status) filter.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [donations, total] = await Promise.all([
      FoodDonation.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      FoodDonation.countDocuments(filter),
    ]);
    res.json({ success: true, donations, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.deleteDonation = async (req, res, next) => {
  try {
    const donation = await FoodDonation.findById(req.params.id);
    if (!donation) return res.status(404).json({ success: false, message: 'Donation not found' });

    const isOwner = donation.donorId.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') return res.status(403).json({ success: false, message: 'Not authorized' });
    if (!['draft', 'cancelled', 'expired'].includes(donation.status)) {
      return res.status(400).json({ success: false, message: 'Only draft, cancelled or expired donations can be deleted' });
    }

    await donation.deleteOne();
    res.json({ success: true, message: 'Donation deleted' });
  } catch (err) { next(err); }
};
