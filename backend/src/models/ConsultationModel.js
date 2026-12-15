const { createHash, randomBytes, randomUUID, timingSafeEqual } = require('node:crypto');
const pool = require('../config/db');
const { error, transaction } = require('./BookingModel');
const Notification = require('./NotificationModel');

const TYPE = 'consultation.request';
// Giới hạn nội dung thấp hơn TEXT để còn dung lượng cho liên kết và tài khoản.
const MAX_THREAD_BYTES = 60_000;
const MAX_RECORD_BYTES = 65_535;

function accessHash(key) {
  return createHash('sha256').update(key).digest('hex');
}

function newAccessKey() {
  return randomBytes(32).toString('base64url');
}

function notFound() {
  return error(404, 'Không tìm thấy yêu cầu tư vấn.');
}

/** Mã truy cập có thể bị thay thế. Chỉ lưu bản băm và dùng cùng lỗi cho mã sai hoặc phiếu không tồn tại. */
function verifyAccess(payload, key) {
  if (typeof key !== 'string' || key.length !== 43 || !/^[A-Za-z0-9_-]+$/.test(key) || typeof payload.access_hash !== 'string') throw notFound();
  const stored = Buffer.from(payload.access_hash, 'hex');
  const presented = Buffer.from(accessHash(key), 'hex');
  if (stored.length !== presented.length || !timingSafeEqual(stored, presented)) throw notFound();
}

function verifyOwner(payload, customerId) {
  if (!payload.customer_id || payload.customer_id !== String(customerId)) throw notFound();
}

function requestData(row, payload) {
  return {
    id: String(row.id),
    topic: row.title,
    status: row.is_read ? 'handled' : 'pending',
    message: payload.message,
    created_at: row.created_at,
  };
}

function messagesData(payload) {
  return (payload.messages || []).map(({ id, author, message, created_at }) => ({ id, author, message, created_at }));
}

function threadData(row, payload) {
  return { ...requestData(row, payload), messages: messagesData(payload) };
}

/** Chi tiết nội bộ gồm thông tin liên hệ và lịch sử. Danh sách chỉ cần tổng số tin nhắn. */
function manageData(row, payload, includeMessages) {
  return {
    ...requestData(row, payload),
    tour_id: payload.tour_id,
    tour_title: payload.tour_title,
    full_name: payload.full_name,
    phone: payload.phone,
    email: payload.email,
    destination: payload.destination,
    group_size: payload.group_size,
    travel_date: payload.travel_date,
    has_access_link: Boolean(payload.access_hash),
    reply_count: payload.messages?.length || 0,
    ...(includeMessages ? { messages: messagesData(payload) } : {}),
  };
}

async function find(id, connection = pool, lock = false) {
  const [rows] = await connection.query(`SELECT id,title,message,is_read,created_at${lock ? ',CURRENT_TIMESTAMP AS db_now' : ''}
    FROM notifications WHERE id=? AND type=?${lock ? ' FOR UPDATE' : ''}`, [id, TYPE]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

async function savePayload(connection, id, payload, maxBytes = MAX_RECORD_BYTES) {
  const serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
    throw error(409, 'Cuộc tư vấn đã đạt giới hạn lưu trữ. Vui lòng tạo yêu cầu tư vấn mới để tiếp tục.');
  }
  await connection.query('UPDATE notifications SET message=? WHERE id=? AND type=?', [serialized, id, TYPE]);
}

/** Dùng một bản ghi nội bộ cho mỗi yêu cầu. user_id chỉ là chủ kỹ thuật của hộp thư chung. */
async function create(request, customerId = null) {
  let tourTitle = null;
  if (request.tour_id) {
    const [tours] = await pool.query("SELECT title FROM tours WHERE id=? AND status='active'", [request.tour_id]);
    if (!tours[0]) throw Object.assign(new Error('Tour đã chọn không còn được công bố.'), { status: 404 });
    tourTitle = tours[0].title;
  }
  const key = newAccessKey();
  const message = JSON.stringify({
    ...request,
    tour_title: tourTitle,
    access_hash: accessHash(key),
    messages: [],
    ...(customerId ? { customer_id: String(customerId) } : {}),
  });
  const [result] = await pool.query(`INSERT INTO notifications (user_id,type,title,message)
    SELECT id,?,?,? FROM users WHERE role='admin' AND status='active' ORDER BY id LIMIT 1`, [TYPE, request.topic, message]);
  if (!result.affectedRows) {
    throw Object.assign(new Error('Hộp thư tư vấn chưa sẵn sàng.'), { status: 503, code: 'CONSULTATION_INBOX_UNAVAILABLE' });
  }
  return { id: String(result.insertId), access_key: key, ...(customerId ? { saved_to_account: true } : {}) };
}

/** Hộp thư vận hành đọc được các yêu cầu chung theo phân quyền, độc lập với chuông thông báo cá nhân. */
async function list({ page, limit, status, topic }) {
  const conditions = ['type=?'];
  const values = [TYPE];
  if (status) {
    conditions.push('is_read=?');
    values.push(status === 'handled' ? 1 : 0);
  }
  if (topic) {
    conditions.push('title=?');
    values.push(topic);
  }
  const where = conditions.join(' AND ');
  const [[counts], [rows]] = await Promise.all([
    pool.query(`SELECT COUNT(*) AS total FROM notifications WHERE ${where}`, values),
    pool.query(`SELECT id,title,message,is_read,created_at FROM notifications WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, [...values, limit, (page - 1) * limit]),
  ]);
  const total = Number(counts[0].total);
  const data = rows.map(row => manageData(row, JSON.parse(row.message), false));
  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function update(id, status) {
  const [result] = await pool.query('UPDATE notifications SET is_read=? WHERE id=? AND type=?', [status === 'handled' ? 1 : 0, id, TYPE]);
  if (!result.affectedRows) {
    const [rows] = await pool.query('SELECT id FROM notifications WHERE id=? AND type=?', [id, TYPE]);
    if (!rows[0]) throw notFound();
  }
  return { id, status };
}

async function thread(id, key) {
  const row = await find(id);
  const payload = JSON.parse(row.message);
  verifyAccess(payload, key);
  return threadData(row, payload);
}

async function ownedThread(id, customerId) {
  const row = await find(id);
  const payload = JSON.parse(row.message);
  verifyOwner(payload, customerId);
  return threadData(row, payload);
}

/** Liên kết hợp lệ cho phép lưu phiếu cũ. Khóa bản ghi chỉ cho phép gán chủ một lần. */
async function claim(id, key, customerId) {
  return transaction(async connection => {
    const row = await find(id, connection, true);
    const payload = JSON.parse(row.message);
    verifyAccess(payload, key);
    if (payload.customer_id) {
      verifyOwner(payload, customerId);
    } else {
      payload.customer_id = String(customerId);
      await savePayload(connection, id, payload);
      if (payload.messages?.some(entry => entry.author === 'staff')) {
        await Notification.consultationReply(connection, customerId, id);
      }
    }
    return { id, saved_to_account: true };
  });
}

async function detail(id) {
  const row = await find(id);
  return manageData(row, JSON.parse(row.message), true);
}

/** Khóa phiếu để đồng bộ việc gửi tin với đóng phiếu hoặc thay mã truy cập. */
async function appendMessage(id, message, { author, key, customerId }) {
  return transaction(async connection => {
    const row = await find(id, connection, true);
    const payload = JSON.parse(row.message);
    if (author === 'customer') {
      if (customerId) verifyOwner(payload, customerId);
      else verifyAccess(payload, key);
    }
    if (row.is_read) {
      throw error(409, author === 'customer'
        ? 'Phiếu tư vấn đã kết thúc. Bạn vẫn có thể đọc lịch sử trao đổi.'
        : 'Yêu cầu tư vấn đã được xử lý. Hãy mở lại yêu cầu để có thể gửi thêm tin nhắn.');
    }
    payload.messages ??= [];
    payload.messages.push({ id: randomUUID(), author, message, created_at: row.db_now });
    await savePayload(connection, id, payload, MAX_THREAD_BYTES);
    if (author === 'staff' && payload.customer_id) {
      await Notification.consultationReply(connection, payload.customer_id, id);
    }
    return author === 'customer' ? threadData(row, payload) : manageData(row, payload, true);
  });
}

/** Cấp mã cho phiếu cũ hoặc tạo lại liên kết. Mã trước đó hết hiệu lực ngay khi commit. */
async function issueAccessLink(id, rotate) {
  return transaction(async connection => {
    const row = await find(id, connection, true);
    const payload = JSON.parse(row.message);
    if (payload.access_hash && !rotate) {
      throw error(409, 'Yêu cầu đã có liên kết theo dõi. Hãy làm mới để kiểm tra trước khi cấp liên kết mới.');
    }
    const key = newAccessKey();
    payload.access_hash = accessHash(key);
    await savePayload(connection, id, payload);
    return { id, access_key: key };
  });
}

module.exports = { create, list, update, thread, ownedThread, claim, detail, appendMessage, issueAccessLink };
