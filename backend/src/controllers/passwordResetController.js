const validate = require('../validators/authValidator');
const service = require('../services/passwordResetService');

/** Phản hồi giống nhau cho mọi email hợp lệ để không công khai tài khoản đã đăng ký. */
async function forgot(req, res) {
    const body = validate.objectBody(req.body);
    validate.allowFields(body, ['email']);
    await service.requestReset(validate.email(body.email));
    res.status(202).json({ message: 'Nếu email thuộc tài khoản có thể khôi phục, bạn sẽ nhận được liên kết đặt lại mật khẩu.' });
}

/** Chỉ mở biểu mẫu khi mã hợp lệ, chưa thay đổi thông tin người dùng. */
async function verify(req, res) {
    const body = validate.objectBody(req.body);
    validate.allowFields(body, ['token']);
    await service.verify(body.token);
    res.json({ data: { valid: true } });
}

/** Mã được xác minh lại khi khách lưu mật khẩu mới. */
async function reset(req, res) {
    const body = validate.objectBody(req.body);
    validate.allowFields(body, ['token', 'password']);
    await service.reset(body.token, validate.password(body.password));
    res.json({ message: 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.' });
}

module.exports = { forgot, verify, reset };
