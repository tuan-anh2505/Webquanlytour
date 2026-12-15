const router = require('express').Router();
const { createHash } = require('node:crypto');
const controller = require('../controllers/authController');
const recovery = require('../controllers/passwordResetController');
const { authenticate, requireRoles } = require('../middlewares/auth');
const { createRateLimiter } = require('../middlewares/security');

// Các route công khai chỉ dùng khi khách chủ động đăng ký/đăng nhập.
router.post('/register', controller.register);
router.post('/login', controller.login);

// Hạn chế gửi email lặp theo cả IP và địa chỉ được chuẩn hóa.
router.post('/forgot-password', createRateLimiter({ max: 12, windowMs: 3600000 }), createRateLimiter({
    max: 4, windowMs: 3600000,
    keyGenerator(req) {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        return email && email.length <= 255 ? createHash('sha256').update(email).digest('hex') : `invalid:${req.ip}`;
    }
}), recovery.forgot);
const limitReset = createRateLimiter({ max: 20, windowMs: 15 * 60000 });
router.post('/reset-password/verify', limitReset, recovery.verify);
router.post('/reset-password', limitReset, recovery.reset);
// Hồ sơ luôn dựa trên JWT hiện tại, không nhận user_id từ client.
router.get('/me', authenticate, controller.me);
router.patch('/me', authenticate, controller.updateMe);

// Dữ liệu giấy tờ chỉ được trả cho đúng cổng và không lưu trong bộ nhớ đệm HTTP.
router.use('/customer-profile', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
}, authenticate, requireRoles('customer'));
router.get('/customer-profile', controller.customerProfile);
router.put('/customer-profile', controller.updateCustomerProfile);

module.exports = router;
