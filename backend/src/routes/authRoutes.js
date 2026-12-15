const router = require('express').Router();
const controller = require('../controllers/authController');
const { authenticate, requireRoles } = require('../middlewares/auth');

// Các route công khai chỉ dùng khi khách chủ động đăng ký/đăng nhập.
router.post('/register', controller.register);
router.post('/login', controller.login);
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
