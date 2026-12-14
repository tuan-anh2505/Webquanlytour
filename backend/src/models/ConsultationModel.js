const pool = require('../config/db');

const TYPE = 'consultation.request';

/** Dùng một bản ghi nội bộ cho mỗi yêu cầu. user_id chỉ là chủ kỹ thuật của hộp thư chung. */
async function create(request) {
  let tourTitle = null;
  if (request.tour_id) {
    const [tours] = await pool.query("SELECT title FROM tours WHERE id=? AND status='active'", [request.tour_id]);
    if (!tours[0]) throw Object.assign(new Error('Tour đã chọn không còn được công bố.'), { status: 404 });
    tourTitle = tours[0].title;
  }
  const message = JSON.stringify({ ...request, tour_title: tourTitle });
  const [result] = await pool.query(`INSERT INTO notifications (user_id,type,title,message)
    SELECT id,?,?,? FROM users WHERE role='admin' AND status='active' ORDER BY id LIMIT 1`, [TYPE, request.topic, message]);
  if (!result.affectedRows) {
    throw Object.assign(new Error('Hộp thư tư vấn chưa sẵn sàng.'), { status: 503, code: 'CONSULTATION_INBOX_UNAVAILABLE' });
  }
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
  const data = rows.map(row => ({
    ...JSON.parse(row.message),
    id: String(row.id),
    topic: row.title,
    status: row.is_read ? 'handled' : 'pending',
    created_at: row.created_at,
  }));
  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function update(id, status) {
  const [result] = await pool.query('UPDATE notifications SET is_read=? WHERE id=? AND type=?', [status === 'handled' ? 1 : 0, id, TYPE]);
  if (!result.affectedRows) {
    const [rows] = await pool.query('SELECT id FROM notifications WHERE id=? AND type=?', [id, TYPE]);
    if (!rows[0]) throw Object.assign(new Error('Không tìm thấy yêu cầu tư vấn.'), { status: 404 });
  }
  return { id, status };
}

module.exports = { create, list, update };
