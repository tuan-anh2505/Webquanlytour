const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'test-only-password-recovery-secret-32-bytes';
process.env.EMAIL_MODE = 'file';
process.env.SITE_URL = 'http://localhost:5173';
const pool = require('../src/config/db');
const Notification = require('../src/models/NotificationModel');
const recovery = require('../src/services/passwordResetService');
const { getPortalConfig } = require('../src/config/authPortal');
const app = require('../src/app');

test('khôi phục qua email, đổi đúng tài khoản một lần và thu hồi phiên Customer cũ', async t => {
    const customer = { id: '1', full_name: 'Khách kiểm thử', email: 'customer@example.invalid', role: 'customer', status: 'active', password_hash: await bcrypt.hash('Old-password-123', 4) };
    const staff = { id: '2', full_name: 'Staff', email: 'staff@example.invalid', role: 'staff', status: 'active', password_hash: customer.password_hash };
    const accounts = [customer, staff];
    const pending = [];
    const markers = [];
    const safe = ({ password_hash, ...user }) => user;
    async function query(sql, params) {
        if (sql.includes('WHERE email = ?')) return [accounts.filter(user => user.email === params[0]).map(user => ({ ...user }))];
        if (sql.includes('SELECT id, email, password_hash')) return [accounts.filter(user => user.id === params[0] && user.role === 'customer' && user.status === 'active').map(user => ({ ...user }))];
        if (sql.includes('FROM users WHERE id = ?')) {
            const user = accounts.find(row => row.id === params[0]);
            if (!user || (sql.includes('NOT EXISTS') && markers.includes(user.id))) return [[]];
            return [[sql.includes(', password_hash') ? { ...user } : safe(user)]];
        }
        if (sql.startsWith('UPDATE users SET last_login_at')) return [{ affectedRows: 1 }];
        if (sql.startsWith('UPDATE users SET password_hash')) {
            assert.match(sql, /role = 'customer' AND status = 'active'/);
            const [hash, id, previous, expires] = params;
            const target = accounts.find(row => row.id === id && row.password_hash === previous && row.role === 'customer' && row.status === 'active');
            if (!target || expires <= Math.floor(Date.now() / 1000)) return [{ affectedRows: 0 }];
            target.password_hash = hash;
            return [{ affectedRows: 1 }];
        }
        throw new Error('Truy vấn kiểm thử chưa được khai báo.');
    }
    t.mock.method(pool, 'query', query);
    t.mock.method(pool, 'getConnection', async () => ({
        query, async beginTransaction() {}, async commit() {}, async rollback() {}, release() {}
    }));
    t.mock.method(Notification, 'queuePasswordReset', async (account, payload) => {
        if (accounts.some(user => user.id === account.id && user.role === 'customer' && user.status === 'active')) {
            pending.push({ id: String(pending.length + 10), userId: account.id, payload });
        }
    });
    t.mock.method(Notification, 'enqueue', async (connection, id, event) => {
        assert.equal(event.type, 'auth.password-reset');
        assert.equal(event.link, undefined);
        markers.push(id);
    });

    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const api = `http://127.0.0.1:${server.address().port}/api/auth`;
    async function post(path, data) {
        const result = await fetch(api + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        return { status: result.status, body: await result.json() };
    }
    async function session(token) {
        return fetch(api + '/me', { headers: { Authorization: 'Bearer ' + token } });
    }
    const portal = getPortalConfig('customer');
    const legacy = jwt.sign({ portal: 'customer' }, portal.secret, { subject: customer.id, audience: portal.audience, issuer: portal.issuer });
    const login = await post('/login', { email: customer.email, password: 'Old-password-123' });
    const oldSession = login.body.data.token;
    assert.equal(login.status, 200);
    assert.equal((await session(oldSession)).status, 200);
    assert.equal((await session(legacy)).status, 200);

    const registered = await post('/forgot-password', { email: customer.email });
    assert.equal(registered.status, 202);
    assert.deepEqual(await post('/forgot-password', { email: 'unknown@example.invalid' }), registered);
    assert.deepEqual(await post('/forgot-password', { email: staff.email }), registered);
    assert.equal(pending.length, 1);
    assert.ok(!JSON.stringify(pending).includes('http'));
    const mail = await recovery.prepareMail(pending[0]);
    assert.equal(mail.to, customer.email);
    const token = mail.link.split('#token=')[1];
    assert.ok(token);
    const alternate = `${token.slice(0, -1)}${token.endsWith('0') ? '1' : '0'}`;
    assert.equal((await post('/reset-password/verify', { token: alternate })).status, 400);
    assert.deepEqual(await post('/reset-password/verify', { token }), { status: 200, body: { data: { valid: true } } });
    assert.equal(await bcrypt.compare('Old-password-123', customer.password_hash), true);
    assert.equal(markers.length, 0);
    assert.equal(await recovery.prepareMail({ ...pending[0], payload: { ...pending[0].payload, expiresAt: 1 } }), null);
    const expiredClock = t.mock.method(Date, 'now', () => pending[0].payload.expiresAt * 1000);
    try { await assert.rejects(recovery.verify(token), { status: 400 }); }
    finally { expiredClock.mock.restore(); }

    const attempts = await Promise.all([
        post('/reset-password', { token, password: 'New-password-456' }),
        post('/reset-password', { token, password: 'New-password-789' })
    ]);
    assert.deepEqual(attempts.map(result => result.status).sort(), [200, 400]);
    assert.deepEqual(markers, [customer.id]);
    assert.equal((await post('/reset-password/verify', { token })).status, 400);
    assert.equal(await recovery.prepareMail(pending[0]), null);
    assert.equal((await session(oldSession)).status, 401);
    assert.equal((await session(legacy)).status, 401);
    assert.equal((await post('/login', { email: customer.email, password: 'Old-password-123' })).status, 401);
    const newPassword = attempts[0].status === 200 ? 'New-password-456' : 'New-password-789';
    const newLogin = await post('/login', { email: customer.email, password: newPassword });
    assert.equal(newLogin.status, 200);
    const current = await session(newLogin.body.data.token);
    assert.equal(current.status, 200);
    assert.equal((await current.json()).data.password_hash, undefined);
});
