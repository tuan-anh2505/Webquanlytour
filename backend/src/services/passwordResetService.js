const { createHmac, hkdfSync, randomBytes, timingSafeEqual } = require('node:crypto');
const bcrypt = require('bcrypt');
const { getPortalConfig } = require('../config/authPortal');
const { getMailConfig } = require('../config/mail');
const User = require('../models/UserModel');
const Notification = require('../models/NotificationModel');
const { transaction } = require('../models/BookingModel');

const LIFETIME_SECONDS = 30 * 60;
const subject = 'Đặt lại mật khẩu Webquanlytour';

function nowInSeconds() { return Math.floor(Date.now() / 1000); }

/** Khóa riêng cho khôi phục mật khẩu, khác mục đích ký phiên đăng nhập và các webhook. */
function sign(purpose, message) {
    const key = Buffer.from(hkdfSync('sha256', getPortalConfig('customer').secret,
        'webquanlytour-auth-v1', 'password-reset-v1', 32));
    return createHmac('sha256', key).update(purpose + '\0').update(message).digest('hex');
}

function matches(expected, value) {
    return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
        && timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(value, 'hex'));
}

function invalidLink() {
    return Object.assign(new Error('Liên kết đặt lại mật khẩu không hợp lệ, đã hết hạn hoặc đã được sử dụng.'), { status: 400 });
}

function usableSite(config) {
    try {
        const site = new URL(config.siteUrl);
        return site.origin === config.siteUrl && (site.protocol === 'https:' ||
            (site.protocol === 'http:' && process.env.NODE_ENV !== 'production'));
    } catch {
        return false;
    }
}

/** Hàng đợi chỉ nhận Customer đang hoạt động. Yêu cầu cho địa chỉ khác có cùng phản hồi. */
async function requestReset(email) {
    const config = getMailConfig();
    if (config.mode === 'disabled' || !usableSite(config)) {
        throw Object.assign(new Error('Dịch vụ email khôi phục đang tạm thời không khả dụng.'), { status: 503 });
    }
    const account = await User.findByEmail(email) || { id: '0', password_hash: '' };
    // Dùng cùng số truy vấn cho cả địa chỉ chưa tồn tại. SQL loại id=0 và tài khoản không đủ điều kiện.
    await Notification.queuePasswordReset(account, {
        credentialVersion: sign('mail', account.password_hash),
        expiresAt: nowInSeconds() + LIFETIME_SECONDS
    });
}

/** Tạo liên kết lúc gửi để outbox và nhật ký không chứa mã khôi phục có thể sử dụng. */
async function prepareMail(job) {
    const { expiresAt, credentialVersion } = job.payload;
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= nowInSeconds() || !usableSite(getMailConfig())) return null;
    const account = await User.findResetAccount(job.userId);
    if (!account || !matches(sign('mail', account.password_hash), credentialVersion)) return null;
    const nonce = randomBytes(18).toString('base64url');
    const content = `${account.id}.${expiresAt}.${nonce}`;
    const token = `${content}.${sign('link', content + '\0' + account.password_hash)}`;
    return {
        notificationId: String(job.id),
        to: account.email,
        subject,
        text: 'Bạn đã yêu cầu đặt lại mật khẩu Webquanlytour. Mở liên kết để đặt mật khẩu mới. Liên kết có hiệu lực trong 30 phút kể từ khi yêu cầu và chỉ dùng để đặt lại mật khẩu một lần. Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.',
        link: '/reset-password#token=' + token
    };
}

/** Xác minh liên kết và phiên bản mật khẩu. Bước mở liên kết không thay đổi tài khoản. */
async function verify(token) {
    const fields = typeof token === 'string' && /^([1-9]\d{0,19})\.(\d{10})\.([A-Za-z0-9_-]{24})\.([a-f0-9]{64})$/.exec(token);
    if (!fields) throw invalidLink();
    const [, id, expires, nonce, signature] = fields;
    const expiresAt = Number(expires);
    if (expiresAt <= nowInSeconds() || BigInt(id) > 18446744073709551615n) throw invalidLink();
    const account = await User.findResetAccount(id);
    const content = `${id}.${expires}.${nonce}`;
    if (!account || !matches(sign('link', content + '\0' + account.password_hash), signature)) throw invalidLink();
    return { account, expiresAt };
}

/** Điều kiện so sánh hash trong UPDATE khóa việc dùng lại mã giữa nhiều yêu cầu đồng thời. */
async function reset(token, password) {
    const { account, expiresAt } = await verify(token);
    const newHash = await bcrypt.hash(password, 12);
    await transaction(async connection => {
        const changed = await User.replaceCustomerPassword(connection, account, newHash, expiresAt);
        if (!changed) throw invalidLink();
        await Notification.enqueue(connection, account.id, {
            type: 'auth.password-reset',
            title: 'Mật khẩu Webquanlytour đã được đặt lại',
            message: 'Mật khẩu tài khoản của bạn vừa được đặt lại và các phiên đăng nhập cũ đã hết hiệu lực. Nếu bạn không thực hiện thay đổi này, hãy liên hệ với bộ phận hỗ trợ.'
        });
    });
}

module.exports = { requestReset, prepareMail, verify, reset };
