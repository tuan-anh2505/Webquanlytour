const express = require('express');
const { authenticate, requireRoles } = require('../middlewares/auth');
const { allowFields, objectBody, userId } = require('../validators/authValidator');
const payment = require('../services/paymentService');
const monitor = require('../services/monitoringService');

const router = express.Router();
const responses = Object.freeze({
    '00': 'Confirm Success',
    '01': 'Order not found',
    '02': 'Order already confirmed',
    '04': 'Invalid amount',
    '97': 'Invalid signature',
    '99': 'Unknown error'
});

router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

router.post('/bookings/:id', authenticate, requireRoles('customer'), async (req, res) => {
    if (req.body !== undefined) {
        objectBody(req.body);
        allowFields(req.body, []);
    }
    const data = await payment.createVnpayCheckout(userId(req.params.id), req.user.id, req.ip);
    res.status(201).json({ data });
});

/** IPN là callback máy chủ. Trả đúng mã giao thức để VNPAY nhận diện retry. */
router.get('/ipn', async (req, res, next) => {
    let code;
    try {
        const result = await payment.processVnpayIpn(req.query);
        code = result.replayed ? '02' : '00';
    } catch (error) {
        if (error.status === 503) return next(error);
        code = error.rspCode || (error.status === 404 ? '01' : '99');
        if (code === '99' && !error.status) {
            void monitor.recordError({ requestId: req.requestId, method: req.method, route: 'vnpay-ipn', code: error.code || 'VNPAY_IPN_ERROR' });
        }
    }
    res.json({ RspCode: code, Message: responses[code] });
});

/** Trình duyệt quay về trang thanh toán chính chủ và đọc trạng thái đã nhận qua IPN. */
router.get('/return', async (req, res) => {
    res.redirect(303, await payment.vnpayReturnPath(req.query));
});

module.exports = router;
