const { createHmac } = require('node:crypto');
const { getPortalConfig } = require('./authPortal');

/** Phiên Customer gắn với phiên bản mật khẩu mà hệ thống đã xác thực lúc đăng nhập. */
function customerSessionVersion(passwordHash) {
    return createHmac('sha256', getPortalConfig('customer').secret)
        .update('webquanlytour/customer-session/v1\0')
        .update(passwordHash)
        .digest('hex');
}

module.exports = { customerSessionVersion };
