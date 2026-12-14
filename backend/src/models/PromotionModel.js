const pool = require('../config/db');
const Booking = require('./BookingModel');
const validate = require('../validators/promotionValidator');

/** Đọc/khóa một mã và kiểm tra giờ hiệu lực bằng cùng đồng hồ với booking. */
async function available(code, now, connection = pool, lock = false) {
  const [rows] = await connection.query(`SELECT * FROM promotions WHERE code=?${lock ? ' FOR UPDATE' : ''}`, [code]);
  const row = rows[0];
  if (!row || row.status !== 'active' || row.valid_from > now || row.valid_until <= now) {
    throw Booking.error(409, 'Mã giảm giá không tồn tại hoặc không có hiệu lực.');
  }
  if (Number(row.used_count) >= (row.max_usage ?? validate.MAX_USAGE)) {
    throw Booking.error(409, 'Mã giảm giá đã hết lượt sử dụng.');
  }
  return row;
}

async function byId(id, connection = pool, lock = false) {
  const [rows] = await connection.query(`SELECT * FROM promotions WHERE id=?${lock ? ' FOR UPDATE' : ''}`, [id]);
  if (!rows[0]) throw Booking.error(404, 'Không tìm thấy mã giảm giá.');
  return rows[0];
}

/** Dùng cùng transaction khóa lịch và giữ chỗ để không vượt số lượt giữa các tour. */
async function use(connection, id) {
  const [result] = await connection.query(
    'UPDATE promotions SET used_count=used_count+1 WHERE id=? AND used_count < COALESCE(max_usage,?)',
    [id, validate.MAX_USAGE]
  );
  if (result.affectedRows !== 1) throw Booking.error(409, 'Mã giảm giá đã hết lượt sử dụng.');
}

/** Trả lượt của đơn chưa thanh toán khi trạng thái pending chuyển sang expired/cancelled. */
async function release(connection, id) {
  if (!id) return;
  await connection.query('UPDATE promotions SET used_count=used_count-1 WHERE id=? AND used_count>0', [id]);
}

async function list({ page, limit, q, status }) {
  const clauses = [], params = [];
  if (q) { clauses.push('code LIKE ?'); params.push(`%${q}%`); }
  if (status) { clauses.push('status=?'); params.push(status); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [[[count]], [rows]] = await Promise.all([
    pool.query(`SELECT COUNT(*) AS total FROM promotions ${where}`, params),
    pool.query(`SELECT * FROM promotions ${where} ORDER BY valid_from DESC,id DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit])
  ]);
  const total = Number(count.total);
  return { data: rows, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function create(data) {
  validate.validateTerms(data);
  try {
    const [result] = await pool.query('INSERT INTO promotions SET ?', data);
    return byId(String(result.insertId));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw Booking.error(409, 'Mã giảm giá đã tồn tại.');
    throw error;
  }
}

async function update(id, data) {
  return Booking.transaction(async connection => {
    const row = await byId(id, connection, true);
    validate.validateTerms({ ...row, ...data });
    await connection.query('UPDATE promotions SET ? WHERE id=?', [data, id]);
    return byId(id, connection);
  });
}

module.exports = { available, byId, use, release, list, create, update };
