// Nhật ký được kiểm thử riêng ở operations.test; không ghi audit vào database thật.
require('../src/models/AuditModel').record = async () => {};
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'phase3-tests-secret-at-least-thirty-two-bytes';
process.env.INTERNAL_JWT_SECRET = 'phase3-operations-secret-not-same-customer-key';
process.env.INTERNAL_ALLOWED_IPS = '127.0.0.1,::1';
const pool = require('../src/config/db');
const User = require('../src/models/UserModel');
const Content = require('../src/models/ContentModel');
const Operations = require('../src/models/OperationsModel');
const Notification = require('../src/models/NotificationModel');
const Consultation = require('../src/models/ConsultationModel');
const { getPortalConfig } = require('../src/config/authPortal');
pool.query = pool.getConnection = async () => { throw new Error('HTTP test không được đọc/ghi DB thật.'); };
const app = require('../src/app');
let server, base;
before(async () => { server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = `http://127.0.0.1:${server.address().port}/api`; });
after(async () => { await new Promise(resolve => server.close(resolve)); await pool.end(); });
function setup(t, permissions = []) {
  t.mock.method(User, 'findById', async id => ({ id, role: id === '1' ? 'admin' : id === '2' ? 'staff' : 'customer', status: 'active' }));
  t.mock.method(User, 'permissionsFor', async () => permissions);
}
function token(id, portal) { const config = getPortalConfig(portal); return jwt.sign({ portal }, config.secret, { subject: id, issuer: config.issuer, audience: config.audience, algorithm: 'HS256', expiresIn: '1h' }); }
async function request(route, { id, portal = 'customer', method = 'GET', body } = {}) {
  const response = await fetch(base + route, { method, headers: { ...(id ? { Authorization: `Bearer ${token(id,portal)}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
}

test('Guest đọc bài viết và review, không bị customer middleware chặn nhầm', async t => {
  t.mock.method(Content, 'articles', async () => ({ data: [] }));
  t.mock.method(Content, 'article', async () => ({ id: '7', title: 'Public' }));
  t.mock.method(Content, 'reviews', async () => ({ data: [], summary: { total: 0 } }));
  assert.equal((await request('/articles')).status, 200);
  assert.equal((await request('/articles/public-story')).status, 200);
  assert.equal((await request('/tours/1/reviews')).status, 200);
  assert.equal((await request('/wishlist')).status, 401);
  assert.equal((await request('/notifications')).status, 401);
});

test('Guest gửi yêu cầu tư vấn đã đồng ý và nhận xác nhận không kèm dữ liệu liên hệ', async t => {
  const access = { id: '8', access_key: 'X'.repeat(43) };
  const create = t.mock.method(Consultation, 'create', async data => {
    assert.equal(data.topic, 'group');
    assert.equal(data.phone, '0900000000');
    assert.equal(data.group_size, 12);
    return access;
  });
  const body = { topic: 'group', full_name: 'Khách kiểm thử', message: 'Tư vấn lịch đi', group_size: 12, phone: '0900 000 000', consent: true };
  assert.equal((await request('/consultations', { method: 'POST', body: { ...body, consent: false } })).status, 400);
  assert.equal((await request('/consultations', { method: 'POST', body: { ...body, phone: '' } })).status, 400);
  assert.equal((await request('/consultations', { method: 'POST', body: { ...body, customer_id: '3' } })).status, 400);
  assert.deepEqual(await request('/consultations', { method: 'POST', body }), { status: 201, body: { data: { received: true, ...access } } });
  assert.equal(create.mock.callCount(), 1);
});

test('Yêu cầu tư vấn chỉ đọc và cập nhật bằng quyền nội bộ tương ứng', async t => {
  setup(t, ['consultations.read']);
  const list = t.mock.method(Consultation, 'list', async filter => {
    assert.equal(filter.status, 'pending');
    return { data: [] };
  });
  const update = t.mock.method(Consultation, 'update', async (id, status) => ({ id, status }));
  const detail = t.mock.method(Consultation, 'detail', async id => ({ id, messages: [] }));
  assert.equal((await request('/manage/consultations')).status, 401);
  assert.equal((await request('/manage/consultations', { id: '3' })).status, 401);
  assert.equal((await request('/manage/consultations?status=pending', { id: '2', portal: 'operations' })).status, 200);
  assert.equal((await request('/manage/consultations/8', { id: '2', portal: 'operations' })).status, 200);
  assert.equal((await request('/manage/consultations/8/messages', { id: '2', portal: 'operations', method: 'POST', body: { message: 'Xin chào' } })).status, 403);
  assert.equal((await request('/manage/consultations/8/access-link', { id: '2', portal: 'operations', method: 'POST', body: {} })).status, 403);
  assert.equal((await request('/manage/consultations/8', { id: '2', portal: 'operations', method: 'PATCH', body: { status: 'handled' } })).status, 403);
  assert.deepEqual((await request('/manage/consultations/8', { id: '1', portal: 'operations', method: 'PATCH', body: { status: 'handled' } })).body.data, { id: '8', status: 'handled' });
  assert.equal(list.mock.callCount(), 1);
  assert.equal(update.mock.callCount(), 1);
  assert.equal(detail.mock.callCount(), 1);
});

test('Nhân viên chỉ có quyền ghi có thể đổi trạng thái nhưng không có quyền đọc, trả lời hoặc cấp liên kết', async t => {
  setup(t, ['consultations.write']);
  t.mock.method(Consultation, 'update', async (id, status) => ({ id, status }));
  const staff = { id: '2', portal: 'operations' };
  assert.equal((await request('/manage/consultations/8', staff)).status, 403);
  assert.equal((await request('/manage/consultations/8/messages', { ...staff, method: 'POST', body: { message: 'Xin chào' } })).status, 403);
  assert.equal((await request('/manage/consultations/8/access-link', { ...staff, method: 'POST', body: {} })).status, 403);
  assert.equal((await request('/manage/consultations/8', { ...staff, method: 'PATCH', body: { status: 'pending' } })).status, 200);
});

/** Mô phỏng các truy vấn riêng của hộp thư và kiểm tra cập nhật nội dung có khóa hàng. */
function consultationStorage(t, { notices = [], excludedRecipients = new Set() } = {}) {
  const dbDate = '2026-12-15 12:00:00';
  const rows = new Map([['8', {
    id: '8', title: 'tour', is_read: 0, created_at: dbDate,
    message: JSON.stringify({ message: 'Phiếu cũ', full_name: 'Khách cũ' }),
  }]]);
  async function query(sql, params) {
    if (sql.startsWith('INSERT INTO notifications (user_id,type,title,message,link_url)')) {
      assert.match(sql, /SELECT id,'support\.consultation\.reply',\?,\?,\? FROM users WHERE id=\? AND role='customer' AND status='active'/);
      const [title, message, link_url, user_id] = params;
      if (excludedRecipients.has(user_id)) return [{ affectedRows: 0 }];
      const id = String(100 + notices.length);
      notices.push({ id, user_id, type: 'support.consultation.reply', title, message, link_url, is_read: 0, created_at: dbDate });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (sql.startsWith('INSERT INTO notifications')) {
      const [type, title, message] = params;
      assert.equal(type, 'consultation.request');
      const id = String(rows.size + 8);
      rows.set(id, { id, title, message, is_read: 0, created_at: dbDate });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (sql.includes("user_id=? AND type NOT LIKE 'mail.%'")) {
      const own = notices.filter(notice => notice.user_id === params[0]);
      if (sql.startsWith('SELECT COUNT(*)')) return [[{ total: own.length, unread: own.filter(notice => !notice.is_read).length }]];
      return [own.toReversed()];
    }
    if (sql.startsWith('SELECT COUNT(*)')) return [[{ total: rows.size }]];
    if (sql.includes('ORDER BY id DESC LIMIT')) return [[...rows.values()]];
    const updating = sql.startsWith('UPDATE');
    const id = params[updating ? 1 : 0];
    assert.equal(params[updating ? 2 : 1], 'consultation.request');
    const row = rows.get(id);
    if (!updating) return [row ? [{ ...row, db_now: dbDate }] : []];
    if (!row) return [{ affectedRows: 0 }];
    if (sql.startsWith('UPDATE notifications SET is_read')) row.is_read = params[0];
    else if (sql.startsWith('UPDATE notifications SET message')) row.message = params[0];
    else assert.fail('Truy vấn cập nhật ngoài phạm vi kiểm thử');
    return [{ affectedRows: 1 }];
  }
  t.mock.method(pool, 'query', query);
  t.mock.method(pool, 'getConnection', async () => {
    let lockedId;
    return {
      async beginTransaction() {}, async commit() {}, async rollback() {}, release() {},
      async query(sql, params) {
        if (sql.endsWith('FOR UPDATE')) lockedId = params[0];
        else if (sql.startsWith('UPDATE notifications SET message')) assert.equal(params[1], lockedId);
        else assert.ok(lockedId, 'Thông báo phản hồi phải ghi khi đang giữ khóa phiếu');
        return query(sql, params);
      },
    };
  });
  return rows;
}

test('Hai bên trao đổi tư vấn, đóng và mở lại phiếu, cấp lại liên kết và giữ riêng thông tin liên hệ', async t => {
  setup(t, ['consultations.read', 'consultations.write']);
  const rows = consultationStorage(t);
  const staff = { id: '2', portal: 'operations' };
  const post = (route, body, options) => request(route, { ...options, method: 'POST', body });
  const created = await post('/consultations', {
    topic: 'visa', full_name: 'Họ tên của khách', email: 'customer@example.org',
    message: 'Tư vấn visa', consent: true,
  });
  assert.equal(created.status, 201);
  const { id, access_key: key } = created.body.data;
  assert.match(key, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(JSON.parse(rows.get(id).message).access_hash, createHash('sha256').update(key).digest('hex'));
  assert.ok(!rows.get(id).message.includes(key));

  const publicPath = `/consultations/${id}`;
  const managePath = `/manage${publicPath}`;
  const guestOpen = await post(`${publicPath}/thread`, { key });
  assert.equal(guestOpen.status, 200);
  assert.deepEqual(Object.keys(guestOpen.body.data).sort(), ['created_at', 'id', 'message', 'messages', 'status', 'topic']);
  const badAccess = await post(`${publicPath}/thread`, { key: 'bad' });
  const absent = await post('/consultations/99/thread', { key });
  assert.equal(badAccess.status, 404);
  assert.equal(absent.status, 404);
  assert.equal(badAccess.body.message, absent.body.message);
  assert.equal((await post(`${publicPath}/messages`, { key: 'bad', message: 'Tin không hợp lệ' })).status, 404);
  assert.equal((await post(`${publicPath}/messages`, { key, message: 'Xin chào', author: 'staff' })).status, 400);

  const response = await post(`${managePath}/messages`, { message: 'Tư vấn viên xin chào' }, staff);
  assert.equal(response.status, 201);
  assert.equal(response.body.data.email, 'customer@example.org');
  assert.equal(response.body.data.has_access_link, true);
  assert.equal(response.body.data.messages[0].author, 'staff');
  assert.ok(!JSON.stringify(response.body).includes('access_hash'));
  const reply = await post(`${publicPath}/messages`, { key, message: 'Cảm ơn, tôi cần hỏi thêm' });
  assert.equal(reply.status, 201);
  assert.deepEqual(reply.body.data.messages.map(item => item.author), ['staff', 'customer']);
  assert.equal(reply.body.data.messages[0].message, 'Tư vấn viên xin chào');
  assert.ok(!JSON.stringify(reply.body).includes('customer@example.org'));
  const list = await request('/manage/consultations', staff);
  const listItem = list.body.data.find(item => item.id === id);
  assert.equal(listItem.reply_count, 2);
  assert.ok(!Object.hasOwn(listItem, 'messages'));
  assert.ok(!JSON.stringify(list.body).includes('access_hash'));

  assert.equal((await request(managePath, { ...staff, method: 'PATCH', body: { status: 'handled' } })).status, 200);
  assert.equal((await post(`${publicPath}/thread`, { key })).body.data.status, 'handled');
  assert.equal((await post(`${managePath}/messages`, { message: 'Phiếu đã đóng' }, staff)).status, 409);
  assert.equal((await post(`${publicPath}/messages`, { key, message: 'Phiếu đã đóng' })).status, 409);
  assert.equal((await post(`${managePath}/access-link`, {}, staff)).status, 409);
  assert.equal((await post(`${managePath}/access-link`, { rotate: 'true' }, staff)).status, 400);
  const rotated = await post(`${managePath}/access-link`, { rotate: true }, staff);
  assert.equal(rotated.status, 200);
  assert.notEqual(rotated.body.data.access_key, key);
  assert.equal((await post(`${publicPath}/thread`, { key })).status, 404);
  assert.equal((await request(managePath, { ...staff, method: 'PATCH', body: { status: 'pending' } })).status, 200);
  const continued = await post(`${publicPath}/messages`, { key: rotated.body.data.access_key, message: 'Đã mở lại' });
  assert.equal(continued.status, 201);
  assert.equal(continued.body.data.messages.length, 3);

  assert.equal((await request('/manage/consultations/8', staff)).body.data.has_access_link, false);
  const legacy = await post('/manage/consultations/8/access-link', {}, staff);
  assert.equal((await post('/consultations/8/thread', { key: legacy.body.data.access_key })).body.data.message, 'Phiếu cũ');

  const legacyRow = rows.get('8');
  const legacyPayload = JSON.parse(legacyRow.message);
  legacyPayload.messages = Array.from({ length: 13 }, (_, index) => ({
    id: String(index + 1), author: 'staff', message: '界'.repeat(1450), created_at: legacyRow.created_at,
  }));
  const previousHistory = JSON.stringify(legacyPayload);
  assert.ok(Buffer.byteLength(previousHistory, 'utf8') < 60_000);
  legacyRow.message = previousHistory;
  assert.equal((await post('/consultations/8/messages', { key: legacy.body.data.access_key, message: '界'.repeat(1450) })).status, 409);
  assert.equal(legacyRow.message, previousHistory);
});

async function liveConsultation(t, route, options = {}) {
  const controller = new AbortController();
  t.after(() => controller.abort());
  const { id, key, portal = 'operations' } = options;
  const response = await fetch(base + route, {
    method: key ? 'POST' : 'GET',
    headers: key ? { 'Content-Type': 'application/json' } : { Authorization: `Bearer ${token(id, portal)}` },
    ...(key ? { body: JSON.stringify({ key }) } : {}),
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/event-stream/);
  assert.equal(response.headers.get('x-accel-buffering'), 'no');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  return {
    async next() {
      while (!buffer.includes('\n\n')) {
        const chunk = await reader.read();
        assert.equal(chunk.done, false);
        buffer += decoder.decode(chunk.value, { stream: true });
      }
      const boundary = buffer.indexOf('\n\n');
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const [event, payload] = frame.split('\n');
      return { event: event.slice('event: '.length), payload: JSON.parse(payload.slice('data: '.length)) };
    },
    close: () => controller.abort(),
  };
}

test('Customer nhận thông báo phản hồi và trở lại đúng cuộc tư vấn qua tài khoản', async t => {
  setup(t, ['consultations.read', 'consultations.write']);
  const notices = [];
  const excludedRecipients = new Set();
  const stored = consultationStorage(t, { notices, excludedRecipients });
  const customer = { id: '3' };
  const otherCustomer = { id: '4' };
  const staff = { id: '2', portal: 'operations' };
  const form = { topic: 'visa', full_name: 'Khách kiểm thử', email: 'fixture@example.org', message: 'Tư vấn visa', consent: true };
  const post = (route, body, options) => request(route, { ...options, method: 'POST', body });
  assert.equal((await post('/consultations', form, staff)).status, 401);
  const receipt = await post('/consultations', form, customer);
  assert.equal(receipt.status, 201);
  const { id, access_key: key, saved_to_account: saved } = receipt.body.data;
  assert.equal(saved, true);
  assert.equal(JSON.parse(stored.get(id).message).customer_id, customer.id);
  assert.equal(notices.length, 0);
  const thread = `/consultations/${id}`;
  assert.equal((await request(`${thread}/events`)).status, 401);
  assert.equal((await request(`${thread}/events`, staff)).status, 401);
  assert.equal((await request(`${thread}/events`, otherCustomer)).status, 404);
  assert.equal((await post(`${thread}/account/messages`, { message: 'Không chính chủ' }, otherCustomer)).status, 404);
  assert.equal((await post(`${thread}/claim`, { key }, otherCustomer)).status, 404);
  const first = await post(`/manage${thread}/messages`, { message: 'Phản hồi lúc khách đã rời trang' }, staff);
  assert.equal(first.status, 201);
  const inbox = await request('/notifications', customer);
  assert.equal(inbox.status, 200);
  assert.equal(inbox.body.unread, 1);
  assert.deepEqual(inbox.body.data.map(notice => [notice.type, notice.link_url, notice.is_read]), [['support.consultation.reply', `/tu-van/${id}`, 0]]);
  assert.doesNotMatch(JSON.stringify(inbox.body), /fixture@example\.org|access_key|access_hash|Phản hồi lúc khách đã rời trang/);
  assert.equal((await request('/notifications', otherCustomer)).body.data.length, 0);

  const stream = await liveConsultation(t, `${thread}/events`, { ...customer, portal: 'customer' });
  assert.deepEqual((await stream.next()).payload.data.messages.map(entry => entry.author), ['staff']);
  const reply = await post(`${thread}/account/messages`, { message: 'Khách hỏi tiếp từ thông báo' }, customer);
  assert.equal(reply.status, 201);
  assert.doesNotMatch(JSON.stringify(reply.body), /customer_id|fixture@example\.org|access_key|access_hash/);
  assert.deepEqual((await stream.next()).payload.data.messages.map(entry => entry.author), ['staff', 'customer']);
  assert.equal(notices.length, 1);
  assert.equal((await post(`/manage${thread}/messages`, { message: 'Phản hồi tiếp theo' }, staff)).status, 201);
  assert.equal((await stream.next()).payload.data.messages.length, 3);
  assert.equal(notices.length, 2);
  excludedRecipients.add(customer.id);
  assert.equal((await post(`/manage${thread}/messages`, { message: 'Tài khoản không còn hoạt động' }, staff)).status, 201);
  assert.equal(notices.length, 2);
  stream.close();
});

test('Phiếu cũ được lưu bằng khóa riêng và chỉ nhắc phản hồi cũ một lần', async t => {
  setup(t, ['consultations.read', 'consultations.write']);
  const notices = [];
  const stored = consultationStorage(t, { notices });
  const customer = { id: '3' };
  const admin = { id: '1', portal: 'operations' };
  const post = (route, body, options) => request(route, { ...options, method: 'POST', body });
  const claim = '/consultations/8/claim';
  const issued = await post('/manage/consultations/8/access-link', {}, admin);
  const key = issued.body.data.access_key;
  assert.equal((await post('/manage/consultations/8/messages', { message: 'Phản hồi phiếu cũ' }, admin)).status, 201);
  assert.equal(notices.length, 0);
  assert.equal((await post(claim, { key })).status, 401);
  assert.equal((await post(claim, { key: 'bad' }, customer)).status, 404);
  assert.equal((await post(claim, { key, customer_id: '4' }, customer)).status, 400);
  const previous = stored.get('8');
  const fullHistory = JSON.parse(previous.message);
  fullHistory.messages.push(...Array.from({ length: 13 }, (_, index) => ({
    id: `saved-${index}`, author: 'staff', message: '界'.repeat(1500), created_at: previous.created_at,
  })));
  const lastReply = { id: 'saved-last', author: 'staff', message: '', created_at: previous.created_at };
  fullHistory.messages.push(lastReply);
  lastReply.message = 'a'.repeat(60_000 - Buffer.byteLength(JSON.stringify(fullHistory), 'utf8'));
  previous.message = JSON.stringify(fullHistory);
  assert.deepEqual((await post(claim, { key }, customer)).body.data, { id: '8', saved_to_account: true });
  assert.equal((await post(claim, { key }, customer)).status, 200);
  assert.equal((await post(claim, { key }, { id: '4' })).status, 404);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].user_id, '3');
  assert.equal(JSON.parse(stored.get('8').message).customer_id, '3');
  const guest = await post('/consultations/8/thread', { key });
  assert.match(guest.body.data.messages[0].message, /Phản hồi phiếu cũ/);
  assert.doesNotMatch(JSON.stringify(guest.body), /customer_id|access_hash/);
});

test('Trao đổi trực tiếp đẩy nội dung và trạng thái đến hai bên, thu hồi kết nối theo quyền và mã mới', async t => {
  const permissions = ['consultations.read'];
  setup(t, permissions);
  consultationStorage(t);
  const admin = { id: '1', portal: 'operations' };
  const staff = { id: '2', portal: 'operations' };
  const post = (route, body, options) => request(route, { ...options, method: 'POST', body });
  const created = await post('/consultations', { topic: 'visa', full_name: 'Khách kiểm thử',
    email: 'guest@example.org', message: 'Tư vấn visa', consent: true });
  const { id, access_key: key } = created.body.data;
  const publicPath = `/consultations/${id}`;
  const managePath = `/manage${publicPath}`;
  const publicEvents = `${publicPath}/events`;
  const opsEvents = `${managePath}/events`;
  assert.equal((await post(publicEvents, { key: 'wrong' })).status, 404);
  assert.equal((await request(opsEvents)).status, 401);
  assert.equal((await request(opsEvents, { id: '3' })).status, 401);

  const guest = await liveConsultation(t, publicEvents, { key });
  const operator = await liveConsultation(t, opsEvents, { id: staff.id });
  const [guestInitial, opsInitial] = await Promise.all([guest.next(), operator.next()]);
  assert.equal(guestInitial.event, 'thread');
  assert.equal(guestInitial.payload.data.message, 'Tư vấn visa');
  assert.ok(!Object.hasOwn(guestInitial.payload.data, 'email'));
  assert.equal(opsInitial.payload.data.email, 'guest@example.org');

  assert.equal((await post(`${managePath}/messages`, { message: 'Phản hồi tư vấn' }, admin)).status, 201);
  const [guestReply, opsReply] = await Promise.all([guest.next(), operator.next()]);
  assert.equal(guestReply.payload.data.messages[0].author, 'staff');
  assert.equal(opsReply.payload.data.messages[0].message, 'Phản hồi tư vấn');
  assert.doesNotMatch(JSON.stringify(guestReply), /guest@example\.org|access_hash|access_key/);

  assert.equal((await post(`${publicPath}/messages`, { key, message: 'Câu hỏi tiếp theo' })).status, 201);
  assert.equal((await operator.next()).payload.data.messages[1].author, 'customer');
  assert.equal((await guest.next()).payload.data.messages.length, 2);

  // Một phiên Staff đang mở phải mất quyền đọc ngay ở lần cập nhật tiếp theo.
  permissions.splice(0);
  assert.equal((await request(managePath, { ...admin, method: 'PATCH', body: { status: 'handled' } })).status, 200);
  assert.deepEqual(await operator.next(), { event: 'unavailable', payload: { status: 403 } });
  assert.equal((await guest.next()).payload.data.status, 'handled');
  assert.equal((await request(opsEvents, staff)).status, 403);

  const replacement = await post(`${managePath}/access-link`, { rotate: true }, admin);
  assert.deepEqual(await guest.next(), { event: 'unavailable', payload: { status: 404 } });
  const reopened = await liveConsultation(t, publicEvents, { key: replacement.body.data.access_key });
  assert.equal((await reopened.next()).payload.data.messages.length, 2);
  assert.equal((await request(managePath, { ...admin, method: 'PATCH', body: { status: 'pending' } })).status, 200);
  assert.equal((await reopened.next()).payload.data.status, 'pending');
  reopened.close();
});

test('Kết nối trực tiếp nhận ảnh chụp mới nhất khi phiếu đổi trong lúc đọc lần đầu', async t => {
  setup(t);
  consultationStorage(t);
  const admin = { id: '1', portal: 'operations' };
  const link = await request('/manage/consultations/8/access-link', { ...admin, method: 'POST', body: {} });
  const key = link.body.data.access_key;
  const started = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const loadThread = Consultation.thread;
  let first = true;
  t.mock.method(Consultation, 'thread', async (id, accessKey) => {
    const data = await loadThread(id, accessKey);
    if (first) {
      first = false;
      started.resolve();
      await resume.promise;
    }
    return data;
  });

  const connection = liveConsultation(t, '/consultations/8/events', { key });
  try {
    await Promise.race([started.promise, connection]);
    const changed = await request('/manage/consultations/8', { ...admin, method: 'PATCH', body: { status: 'handled' } });
    assert.equal(changed.status, 200);
  } finally {
    resume.resolve();
  }
  const guest = await connection;
  assert.equal((await guest.next()).payload.data.status, 'handled');
  guest.close();
});

test('phiên vận hành không đọc dữ liệu riêng Customer và ngược lại', async t => {
  setup(t);
  assert.equal((await request('/wishlist', { id: '1', portal: 'operations' })).status, 401);
  assert.equal((await request('/manage/articles', { id: '3' })).status, 401);
});

test('Staff thiếu quyền bị403 trước khi gọi thao tác quản lý nội dung', async t => {
  setup(t, ['articles.read']);
  t.mock.method(Content, 'articles', async () => ({ data: [] }));
  assert.equal((await request('/manage/articles', { id: '2', portal: 'operations' })).status, 200);
  assert.equal((await request('/manage/articles', { id: '2', portal: 'operations', method: 'POST', body: {} })).status, 403);
  assert.equal((await request('/manage/dashboard', { id: '2', portal: 'operations' })).status, 403);
  assert.equal((await request('/manage/guides', { id: '2', portal: 'operations' })).status, 403);
});

test('Admin tạo bài gắn đúng tác giả; không nhận author_id do client gán', async t => {
  setup(t);
  t.mock.method(Content, 'saveArticle', async (id, data, authorId) => { assert.equal(authorId, '1'); assert.equal(data.slug, 'bai-moi'); return { id: '8', ...data }; });
  assert.equal((await request('/manage/articles', { id: '1', portal: 'operations', method: 'POST', body: { title: 'Bài mới', content: 'Văn bản' } })).status, 201);
  assert.equal((await request('/manage/articles', { id: '1', portal: 'operations', method: 'POST', body: { title: 'Bài mới', content: 'Text', author_id: '2' } })).status, 400);
});

test('Customer viết review không được gán trạng thái hoặc customer_id', async t => {
  setup(t);
  t.mock.method(Content, 'saveReview', async (tourId, userId, body) => { assert.equal(userId, '3'); return { id: '1', status: 'pending', ...body }; });
  assert.equal((await request('/tours/1/review', { id: '3', method: 'PUT', body: { rating: 5, comment: 'Rất tốt' } })).body.data.status, 'pending');
  assert.equal((await request('/tours/1/review', { id: '3', method: 'PUT', body: { rating: 5, status: 'published' } })).status, 400);
  assert.equal((await request('/manage/reviews/1', { id: '3', method: 'PATCH', body: { status: 'published' } })).status, 401);
});

test('yêu thích và đọc thông báo chỉ dùng user ID từ token', async t => {
  setup(t);
  t.mock.method(Content, 'setWishlist', async (tourId, userId, value) => { assert.equal(userId, '3'); assert.equal(tourId, '7'); return { saved: value }; });
  t.mock.method(Notification, 'markRead', async (userId, notificationId) => { assert.equal(userId, '3'); assert.equal(notificationId, '8'); return { read: true }; });
  assert.equal((await request('/wishlist/7?customer_id=1', { id: '3', method: 'PUT', body: {} })).body.data.saved, true);
  assert.equal((await request('/wishlist/7', { id: '3', method: 'DELETE' })).body.data.saved, false);
  assert.equal((await request('/notifications/8/read?user_id=1', { id: '3', method: 'PATCH', body: {} })).status, 200);
});

test('trip manifest chỉ được yêu cầu khi Staff có bookings.read', async t => {
  setup(t, ['trips.read']);
  t.mock.method(Operations, 'trip', async (id, manifest) => { assert.equal(manifest, false); return { id, manifest: [] }; });
  assert.equal((await request('/manage/trips/7', { id: '2', portal: 'operations' })).status, 200);
});

test('cập nhật chuyến không thể sửa chỗ/giá, hoàn thành cần hai quyền', async t => {
  setup(t, ['trips.write']);
  assert.equal((await request('/manage/trips/7', { id: '2', portal: 'operations', method: 'PATCH', body: { booked_seats: 0 } })).status, 400);
  assert.equal((await request('/manage/trips/7/complete', { id: '2', portal: 'operations', method: 'POST', body: {} })).status, 403);
});

test('phân công không chấp nhận is_lead sai kiểu và guide role giả', async t => {
  setup(t);
  assert.equal((await request('/manage/trips/7/guides', { id: '1', portal: 'operations', method: 'POST', body: { guide_id: '2', is_lead: 'true' } })).status, 400);
  assert.equal((await request('/manage/guides', { id: '1', portal: 'operations', method: 'POST', body: { full_name: 'Guide', role: 'admin' } })).status, 400);
});
