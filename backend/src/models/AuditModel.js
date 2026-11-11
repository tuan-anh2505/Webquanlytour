const pool = require('../config/db');
/** Chỉ lưu metadata đã cho phép; không ghi request body, JWT, email, mật khẩu hoặc giấy tờ. */
function safeDetails(details = {}) {
  return Object.fromEntries(Object.entries(details).filter(([key, value]) => ['requestId','method','route','status','oldStatus','newStatus','gateway','amount','currency','bookingId','paymentId','source'].includes(key) && ['string','number','boolean'].includes(typeof value)).map(([key,value]) => [key, typeof value === 'string' ? value.slice(0,200) : value]));
}
const Audit = {
  /** Có thể truyền connection hiện hữu để audit tài chính cùng commit/rollback nghiệp vụ. */
  async record({ actorId = null, action, entity = 'system', entityId = null, details, ip = null }, connection = pool) {
    await connection.query('INSERT INTO audit_logs (actor_id,action,entity_type,entity_id,details,ip_address) VALUES (?,?,?,?,?,?)', [actorId, String(action).slice(0,100), String(entity).slice(0,100), entityId, JSON.stringify(safeDetails(details)), ip?.slice(0,45) || null]);
  },
  /** Nhật ký phân trang không công bố dữ liệu nhạy cảm của tài khoản thao tác. */
  async list(filter) {
    const where = 'WHERE a.created_at>=? AND a.created_at<DATE_ADD(?,INTERVAL 1 DAY)' + (filter.q ? ' AND (a.action LIKE ? OR a.entity_type LIKE ?)' : '');
    const params = [filter.from, filter.to, ...(filter.q ? [`%${filter.q}%`,`%${filter.q}%`] : [])];
    const [[count]] = await pool.query(`SELECT COUNT(*) AS total FROM audit_logs a ${where}`, params);
    const [rows] = await pool.query(`SELECT a.id,a.actor_id,u.full_name AS actor_name,a.action,a.entity_type,a.entity_id,a.details,a.ip_address,a.created_at FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ${where} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...params,filter.limit,(filter.page - 1) * filter.limit]);
    return { data: rows, meta: { page: filter.page, limit: filter.limit, total: Number(count.total), totalPages: Math.ceil(Number(count.total) / filter.limit) } };
  }
};
module.exports = Audit;
module.exports.safeDetails = safeDetails;
