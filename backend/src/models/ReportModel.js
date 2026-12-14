const pool = require('../config/db');
const { TEST_PAYMENT_GATEWAYS } = require('../config/payment');
/** Tổng SUM có thể lớn hơn DECIMAL(12,2) của một giao dịch, nên đọc bằng BigInt riêng. */
function cents(value) {
  const text = String(value);
  if (!/^(0|[1-9]\d{0,64})(\.\d{1,2})?$/.test(text)) throw new Error('Tổng tiền báo cáo không hợp lệ.');
  const [whole,fraction = ''] = text.split('.'); return BigInt(whole) * 100n + BigInt(fraction.padEnd(2,'0'));
}
/** Chuyển số tiền BigInt về chuỗi DECIMAL, không mất chính xác khi tổng tiền lớn. */
function decimal(value) { const negative = value < 0n; const absolute = negative ? -value : value; return (negative ? '-' : '') + `${absolute / 100n}.${String(absolute % 100n).padStart(2,'0')}`; }
/** Gộp sự kiện thu/hoàn độc lập: refund của đơn cũ vẫn thuộc đúng ngày hoàn tiền. */
function summarize(rows, range, scope) {
  const groups = { daily: new Map(), tours: new Map(), gateways: new Map() };
  const totals = { gross: 0n, returned: 0n, mockGross: 0n, mockReturned: 0n };
  for (const row of rows) {
    const gross = cents(row.gross), returned = cents(row.returned), mock = TEST_PAYMENT_GATEWAYS.includes(row.gateway);
    totals[mock ? 'mockGross' : 'gross'] += gross; totals[mock ? 'mockReturned' : 'returned'] += returned;
    for (const [kind, key] of [['daily',row.day],['tours',String(row.tour_id)],['gateways',row.gateway]]) {
      if (!groups[kind].has(key)) groups[kind].set(key, { key, title: kind === 'tours' ? row.title : key, gross: 0n, returned: 0n, mockGross: 0n, mockReturned: 0n });
      const group = groups[kind].get(key); group[mock ? 'mockGross' : 'gross'] += gross; group[mock ? 'mockReturned' : 'returned'] += returned;
    }
  }
  const serialize = data => ({ ...Object.fromEntries(Object.entries(data).map(([key,value]) => [key,typeof value === 'bigint' ? decimal(value) : value])), net: decimal(data.gross - data.returned), mockNet: decimal(data.mockGross - data.mockReturned) });
  return { range, scope, currency: 'VND', basis: 'Ngày thu tiền / ngày hoàn tiền thành công (giờ Việt Nam)', totals: serialize(totals), ...Object.fromEntries(Object.entries(groups).map(([kind,map]) => [kind,[...map.values()].sort((a,b) => a.key.localeCompare(b.key)).map(serialize)])) };
}
const Report = {
  /** DEMO-VN bị loại mặc định; các cổng thử nghiệm luôn tách khỏi khoản thu thật. */
  async revenue(range, scope = 'live') {
    const predicate = scope === 'demo' ? " AND b.booking_code LIKE 'DEMO-VN-%'" : scope === 'live' ? " AND b.booking_code NOT LIKE 'DEMO-VN-%'" : '';
    const [rows] = await pool.query(`SELECT day,tour_id,title,gateway,SUM(gross) AS gross,SUM(returned) AS returned FROM (
      SELECT DATE_FORMAT(p.paid_at,'%Y-%m-%d') AS day,t.id AS tour_id,t.title,p.payment_gateway AS gateway,p.amount AS gross,0 AS returned FROM payments p JOIN bookings b ON b.id=p.booking_id JOIN tour_schedules s ON s.id=b.schedule_id JOIN tours t ON t.id=s.tour_id WHERE p.status='success' AND p.currency='VND' AND p.paid_at>=? AND p.paid_at<DATE_ADD(?,INTERVAL 1 DAY)${predicate}
      UNION ALL
      SELECT DATE_FORMAT(r.processed_at,'%Y-%m-%d') AS day,t.id AS tour_id,t.title,p.payment_gateway AS gateway,0 AS gross,r.amount AS returned FROM refunds r JOIN payments p ON p.id=r.payment_id JOIN bookings b ON b.id=p.booking_id JOIN tour_schedules s ON s.id=b.schedule_id JOIN tours t ON t.id=s.tour_id WHERE r.status='success' AND p.currency='VND' AND r.processed_at>=? AND r.processed_at<DATE_ADD(?,INTERVAL 1 DAY)${predicate}
    ) events GROUP BY day,tour_id,title,gateway ORDER BY day,tour_id,gateway`, [range.from,range.to,range.from,range.to]);
    return summarize(rows,range,scope);
  }
};
/** Bọc CSV và chặn công thức bảng tính từ tên tour/cổng do người dùng nhập. */
function csvCell(value) { let text = String(value ?? ''); if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text; return '"' + text.replace(/"/g,'""') + '"'; }
function toCsv(report) { const rows = [['Phạm vi',report.scope,'Tiền tệ',report.currency],['Ngày','Thu thật','Hoàn thật','Ròng thật','Thu mock','Hoàn mock','Ròng mock'],...report.daily.map(row => [row.key,row.gross,row.returned,row.net,row.mockGross,row.mockReturned,row.mockNet])]; return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n'); }
module.exports = { ...Report, summarize, decimal, toCsv, csvCell };
