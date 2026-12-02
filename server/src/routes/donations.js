const router = require('express').Router();
const { body } = require('express-validator');
const donationController = require('../controllers/donationController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');

const donationRules = [
  body('title').trim().notEmpty().isLength({ max: 200 }),
  body('category').isIn(['cooked_meals', 'bakery', 'fruits', 'vegetables', 'packaged', 'beverages', 'other']),
  body('quantity').isFloat({ min: 0.1 }),
  body('availableFrom').isISO8601(),
  body('availableUntil').isISO8601(),
  body('pickupAddress').trim().notEmpty(),
];

router.get('/', donationController.list);
router.get('/my', authenticate, authorize('donor'), donationController.myDonations);
router.get('/:id', donationController.getOne);
router.post('/', authenticate, authorize('donor'), upload.array('images', 5), donationRules, validate, donationController.create);
router.patch('/:id', authenticate, upload.array('images', 5), donationController.update);
router.patch('/:id/status', authenticate, donationController.changeStatus);
router.delete('/:id', authenticate, donationController.deleteDonation);

module.exports = router;
