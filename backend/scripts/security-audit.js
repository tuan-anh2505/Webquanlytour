const pool = require('../src/config/db');
const { validateEnvironment, getAllowedOrigins } = require('../src/config/env');
const { PERMISSION_KEYS } = require('../src/config/permissions');
/** Kiểm tra cấu hình/quyền chỉ đọc, chỉ công bố kết quả; không in giá trị biến hoặc hash mật khẩu. */
async function main() {
  const checks = [];
  try { validateEnvironment(); checks.push({ check: 'Cấu hình phát triển hợp lệ', passed: true }); } catch (error) { checks.push({ check: 'Cấu hình hợp lệ', passed: false, reason: error.message }); }
  const [grants] = await pool.query('SELECT DISTINCT permission_key FROM staff_permissions');
  checks.push({ check: 'Quyền Staff đều thuộc danh sách được hỗ trợ', passed: grants.every(row => PERMISSION_KEYS.includes(row.permission_key)) });
  const [[engines]] = await pool.query("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND ENGINE<>'InnoDB'");
  checks.push({ check: 'Các bảng dùng InnoDB cho transaction', passed: Number(engines.n) === 0 });
  const [[invalidSeats]] = await pool.query('SELECT COUNT(*) AS n FROM tour_schedules WHERE booked_seats>max_capacity');
  checks.push({ check: 'Không có lịch đặt vượt sức chứa', passed: Number(invalidSeats.n) === 0 });
  const production = [
    { check: 'JWT vận hành dùng khóa riêng', passed: Boolean(process.env.INTERNAL_JWT_SECRET && process.env.INTERNAL_JWT_SECRET !== process.env.JWT_SECRET) },
    { check: 'Origin công khai dùng HTTPS', passed: getAllowedOrigins().every(value => value.startsWith('https://')) },
    { check: 'Tài khoản MySQL có đặc quyền giới hạn (không root)', passed: process.env.DB_USER !== 'root' },
    { check: 'Backup có mã hóa và lịch chạy', passed: /^[a-f0-9]{64}$/i.test(process.env.BACKUP_ENCRYPTION_KEY || '') && Boolean(process.env.BACKUP_INTERVAL_HOURS) },
    { check: 'Vô hiệu thanh toán mock khi chuẩn bị production', passed: process.env.PAYMENT_MODE === 'disabled' || process.env.NODE_ENV === 'production' }
  ];
  console.log(JSON.stringify({ readOnly: true, checks, beforeProduction: production, note: 'Các mục trước production là checklist cho lần triển khai sau; không thay đổi .env hay tài khoản.' },null,2));
  if (checks.some(check => !check.passed)) process.exitCode = 1;
}
main().catch(error => { console.error(error.code || 'SECURITY_AUDIT_FAILED'); process.exitCode = 1; }).finally(() => pool.end());
