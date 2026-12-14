const express = require('express');
const Promotion = require('../models/PromotionModel');
const validate = require('../validators/promotionValidator');
const { id, list } = require('../validators/siteValidator');
const { authenticateOperations, requireRoles, requirePermission } = require('../middlewares/auth');

const router = express.Router();
router.use(authenticateOperations, requireRoles('admin', 'staff'));
router.get('/', requirePermission('promotions.read'), async (req, res) => {
  res.json(await Promotion.list(list(req.query, validate.STATUSES)));
});
router.post('/', requirePermission('promotions.write'), async (req, res) => {
  res.status(201).json({ data: await Promotion.create(validate.write(req.body)) });
});
router.patch('/:id', requirePermission('promotions.write'), async (req, res) => {
  res.json({ data: await Promotion.update(id(req.params.id, 'Mã giảm giá'), validate.write(req.body, true)) });
});

module.exports = router;
