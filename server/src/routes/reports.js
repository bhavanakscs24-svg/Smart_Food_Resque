const router = require('express').Router();
const { body } = require('express-validator');
const { FeedbackReport } = require('../models/AuditLog');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.post('/', authenticate, [
  body('entityType').isIn(['donation', 'user', 'claim', 'assignment']),
  body('entityId').isMongoId(),
  body('reason').trim().notEmpty().isLength({ max: 1000 }),
  body('category').isIn(['unsafe_food', 'fraud', 'inappropriate', 'quality_issue', 'other']),
], validate, async (req, res, next) => {
  try {
    const { entityType, entityId, reason, category } = req.body;
    const report = await FeedbackReport.create({
      entityType, entityId, reason, category,
      reporterId: req.user._id,
    });
    res.status(201).json({ success: true, report });
  } catch (err) { next(err); }
});

router.get('/my', authenticate, async (req, res, next) => {
  try {
    const reports = await FeedbackReport.find({ reporterId: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, reports });
  } catch (err) { next(err); }
});

module.exports = router;
