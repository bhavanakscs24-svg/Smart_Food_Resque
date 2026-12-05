const router = require('express').Router();
const { body } = require('express-validator');
const FoodRequirement = require('../models/FoodRequirement');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const rules = [
  body('title').trim().notEmpty(),
  body('quantityNeeded').isFloat({ min: 1 }),
  body('urgency').isIn(['low', 'medium', 'high', 'critical']),
];

router.get('/', authenticate, async (req, res, next) => {
  try {
    const filter = req.user.role === 'ngo' ? { ngoId: req.user._id } : {};
    const reqs = await FoodRequirement.find(filter).populate('ngoId', 'name orgProfile').sort({ createdAt: -1 });
    res.json({ success: true, requirements: reqs });
  } catch (err) { next(err); }
});

const ALLOWED_FIELDS = [
  'title', 'categories', 'quantityNeeded', 'quantityUnit', 'servingsNeeded',
  'urgency', 'neededBy', 'notes', 'location', 'address', 'isActive', 'isVegetarianOnly',
];

const pickAllowed = (body) => {
  const data = {};
  ALLOWED_FIELDS.forEach((k) => { if (body[k] !== undefined) data[k] = body[k]; });
  return data;
};

router.post('/', authenticate, authorize('ngo'), rules, validate, async (req, res, next) => {
  try {
    const req_ = await FoodRequirement.create({ ...pickAllowed(req.body), ngoId: req.user._id });
    res.status(201).json({ success: true, requirement: req_ });
  } catch (err) { next(err); }
});

router.patch('/:id', authenticate, authorize('ngo', 'admin'), async (req, res, next) => {
  try {
    const req_ = await FoodRequirement.findById(req.params.id);
    if (!req_) return res.status(404).json({ success: false, message: 'Requirement not found' });
    if (req_.ngoId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    Object.assign(req_, pickAllowed(req.body));
    await req_.save();
    res.json({ success: true, requirement: req_ });
  } catch (err) { next(err); }
});

router.delete('/:id', authenticate, authorize('ngo', 'admin'), async (req, res, next) => {
  try {
    const req_ = await FoodRequirement.findById(req.params.id);
    if (!req_) return res.status(404).json({ success: false, message: 'Requirement not found' });
    if (req_.ngoId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    await req_.deleteOne();
    res.json({ success: true, message: 'Requirement deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
