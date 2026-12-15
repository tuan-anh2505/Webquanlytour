const express = require('express');
const Consultation = require('../models/ConsultationModel');
const validate = require('../validators/consultationValidator');
const { id } = require('../validators/tourValidator');
const { authenticate, authenticateOperations, requireRoles, requirePermission } = require('../middlewares/auth');
const { createRateLimiter } = require('../middlewares/security');
const events = require('../services/consultationEvents');

const publicRouter = express.Router();
const threadLimiter = createRateLimiter({ max: 120, windowMs: 15 * 60000 });
const messageLimiter = createRateLimiter({ max: 20, windowMs: 15 * 60000 });
const publicEventsLimiter = createRateLimiter({ max: 180, windowMs: 15 * 60000 });
const claimLimiter = createRateLimiter({ max: 30, windowMs: 15 * 60000 });

/** Khách vãng lai gửi được phiếu. Khi có token, phải xác thực trước khi gắn phiếu với tài khoản. */
function optionalCustomer(req, res, next) {
  if (req.headers.authorization === undefined) return next();
  return authenticate(req, res, next);
}

/** Phiên đang nhận SSE phải còn quyền ở mỗi lần máy chủ đẩy nội dung mới. */
async function refreshStreamUser(req, res, auth, authorize) {
  if (!res.headersSent) return;
  await new Promise((resolve, reject) => {
    function done(error) { return error ? reject(error) : resolve(); }
    auth(req, res, error => error || !authorize ? done(error) : authorize(req, res, done)).catch(reject);
  });
}

publicRouter.post('/', createRateLimiter({ max: 8, windowMs: 15 * 60000 }), optionalCustomer, async (req, res) => {
  const access = await Consultation.create(validate.create(req.body), req.user?.id);
  res.status(201).json({ data: { received: true, ...access } });
});
publicRouter.post('/:id/thread', threadLimiter, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  res.json({ data: await Consultation.thread(requestId, validate.thread(req.body)) });
});
publicRouter.post('/:id/events', publicEventsLimiter, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  const key = validate.thread(req.body);
  await events.open(req, res, requestId, () => Consultation.thread(requestId, key));
});
publicRouter.get('/:id/events', publicEventsLimiter, authenticate, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  await events.open(req, res, requestId, async () => {
    await refreshStreamUser(req, res, authenticate);
    return Consultation.ownedThread(requestId, req.user.id);
  });
});
publicRouter.post('/:id/claim', claimLimiter, authenticate, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  const data = await Consultation.claim(requestId, validate.thread(req.body), req.user.id);
  res.json({ data });
});
publicRouter.post('/:id/messages', messageLimiter, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  const { key, message } = validate.message(req.body, true);
  const data = await Consultation.appendMessage(requestId, message, { author: 'customer', key });
  events.notify(requestId);
  res.status(201).json({ data });
});
publicRouter.post('/:id/account/messages', messageLimiter, authenticate, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  const { message } = validate.message(req.body);
  const data = await Consultation.appendMessage(requestId, message, { author: 'customer', customerId: req.user.id });
  events.notify(requestId);
  res.status(201).json({ data });
});

const manageRouter = express.Router();
const canRead = requirePermission('consultations.read');
const canWrite = requirePermission('consultations.write');
manageRouter.use(authenticateOperations, requireRoles('admin', 'staff'));
manageRouter.get('/', canRead, async (req, res) => {
  res.json(await Consultation.list(validate.list(req.query)));
});
manageRouter.get('/:id', canRead, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  res.json({ data: await Consultation.detail(requestId) });
});
manageRouter.get('/:id/events', canRead, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  await events.open(req, res, requestId, async () => {
    await refreshStreamUser(req, res, authenticateOperations, canRead);
    return Consultation.detail(requestId);
  });
});
manageRouter.patch('/:id', canWrite, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  const data = await Consultation.update(requestId, validate.update(req.body));
  events.notify(requestId);
  res.json({ data });
});
manageRouter.post('/:id/messages', canRead, canWrite, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  const { message } = validate.message(req.body);
  const data = await Consultation.appendMessage(requestId, message, { author: 'staff' });
  events.notify(requestId);
  res.status(201).json({ data });
});
manageRouter.post('/:id/access-link', canRead, canWrite, async (req, res) => {
  const requestId = id(req.params.id, 'Mã yêu cầu tư vấn');
  const data = await Consultation.issueAccessLink(requestId, validate.accessLink(req.body));
  events.notify(requestId);
  res.json({ data });
});

module.exports = { publicRouter, manageRouter };
