const express = require('express');
const Consultation = require('../models/ConsultationModel');
const validate = require('../validators/consultationValidator');
const { id } = require('../validators/tourValidator');
const { authenticateOperations, requireRoles, requirePermission } = require('../middlewares/auth');
const { createRateLimiter } = require('../middlewares/security');

const publicRouter = express.Router();
// Đầu vào công khai chỉ cho phép gửi. Thông tin khách không xuất hiện trong phản hồi.
publicRouter.post('/', createRateLimiter({ max: 8, windowMs: 15 * 60000 }), async (req, res) => {
  await Consultation.create(validate.create(req.body));
  res.status(201).json({ data: { received: true } });
});

const manageRouter = express.Router();
manageRouter.use(authenticateOperations, requireRoles('admin', 'staff'));
manageRouter.get('/', requirePermission('consultations.read'), async (req, res) => {
  res.json(await Consultation.list(validate.list(req.query)));
});
manageRouter.patch('/:id', requirePermission('consultations.write'), async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  res.json({ data: await Consultation.update(requestId, validate.update(req.body)) });
});

module.exports = { publicRouter, manageRouter };
