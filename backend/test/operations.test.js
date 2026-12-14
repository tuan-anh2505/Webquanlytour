const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'phase4-customer-secret-with-at-least-thirty-two-bytes';
process.env.INTERNAL_JWT_SECRET = 'phase4-operations-secret-with-at-least-thirty-two-bytes';
process.env.INTERNAL_ALLOWED_IPS = '127.0.0.1,::1';
const pool = require('../src/config/db');
const Audit = require('../src/models/AuditModel');
const Report = require('../src/models/ReportModel');
const Home = require('../src/models/HomeModel');
const User = require('../src/models/UserModel');
const { getPortalConfig } = require('../src/config/authPortal');
pool.query = pool.getConnection = async () => { throw new Error('Không đọc/ghi database thật trong unit test.'); };
const app = require('../src/app');
let server,base;
before(async () => { server = app.listen(0,'127.0.0.1'); await new Promise(resolve => server.once('listening',resolve)); base = `http://127.0.0.1:${server.address().port}/api`; });
after(async () => { await new Promise(resolve => server.close(resolve)); await require('../src/services/monitoringService').flush(); await pool.end(); });
/** Token kiểm thử đúng audience; backend vẫn nạp lại quyền từ repository giả. */
function token(id,portal = 'operations') { const config = getPortalConfig(portal); return jwt.sign({ portal },config.secret,{ subject: id, issuer: config.issuer, audience: config.audience, algorithm: 'HS256' }); }
function setup(t,permissions = []) { t.mock.method(User,'findById',async id => ({ id,role: id === '1' ? 'admin' : id === '2' ? 'staff' : 'customer',status: 'active' })); t.mock.method(User,'permissionsFor',async () => permissions); }
async function request(route,id,portal) { return fetch(base + route,{ headers: id ? { Authorization: 'Bearer ' + token(id,portal) } : {} }); }

test('Guest xem trang chủ nhưng không đọc báo cáo, audit hoặc giám sát',async t => {
  t.mock.method(Home,'overview',async () => ({ destinations: [],articles: [],reviews: [] }));
  assert.equal((await request('/home')).status,200);
  for (const route of ['/manage/reports/revenue','/manage/audit-logs','/manage/system']) assert.equal((await request(route)).status,401);
});
test('Customer và Staff thiếu quyền không thể đọc dữ liệu vận hành',async t => {
  setup(t);
  for (const route of ['/manage/reports/revenue','/manage/audit-logs','/manage/system']) { assert.equal((await request(route,'3','customer')).status,401); assert.equal((await request(route,'2')).status,403); }
});
test('Staff reports.read chỉ đọc báo cáo và CSV, không có logs/system',async t => {
  setup(t,['reports.read']);
  t.mock.method(Report,'revenue',async (range,scope) => { assert.equal(scope,'live'); return Report.summarize([],range,scope); });
  assert.equal((await request('/manage/reports/revenue','2')).status,200);
  const csv = await request('/manage/reports/revenue?format=csv','2'); assert.equal(csv.status,200); assert.match(csv.headers.get('content-type'),/text\/csv/); assert.match(await csv.text(),/Thu thật/);
  assert.equal((await request('/manage/audit-logs','2')).status,403); assert.equal((await request('/manage/system','2')).status,403);
});
test('Admin đọc log; bộ lọc sai bị từ chối trước SQL',async t => {
  setup(t); t.mock.method(Audit,'list',async () => ({ data: [],meta: { total: 0 } }));
  assert.equal((await request('/manage/audit-logs','1')).status,200);
  for (const query of ['scope=vendor','from=2026-02-30','from=2020-01-01&to=2026-11-06','scope[]=all','format=html']) assert.equal((await request('/manage/reports/revenue?' + query,'1')).status,400);
});
test('báo cáo giữ chính xác DECIMAL lớn, refund kỳ khác và mock được tách riêng',() => {
  const report = Report.summarize([{ day: '2026-11-01',tour_id: '1',title: 'Tour',gateway: 'bank',gross: '999999999999999.99',returned: '0.00' },{ day: '2026-11-02',tour_id: '1',title: 'Tour',gateway: 'bank',gross: '0.00',returned: '100.01' },{ day: '2026-11-02',tour_id: '2',title: 'Demo',gateway: 'mock',gross: '50.10',returned: '0.10' }],{},'all');
  assert.equal(report.totals.net,'999999999999899.98'); assert.equal(report.totals.mockNet,'50.00'); assert.equal(report.daily[1].net,'-100.01');
});
test('báo cáo không ghi doanh thu VNPAY Sandbox vào tiền thật', () => {
  const rows = [
    { day: '2026-11-01', tour_id: '1', title: 'Tour', gateway: 'bank', gross: '1000000.00', returned: '0.00' },
    { day: '2026-11-01', tour_id: '1', title: 'Tour', gateway: 'vnpay-sandbox', gross: '2670000.00', returned: '50000.00' }
  ];
  const report = Report.summarize(rows, {}, 'all');
  assert.equal(report.totals.net, '1000000.00');
  assert.equal(report.totals.mockNet, '2620000.00');
});
test('CSV chống formula injection, dấu phẩy, xuống dòng và dấu nháy',() => {
  for (const value of ['=HYPERLINK("x")','+SUM(1,2)',' @foo','-1','\tx']) assert.ok(Report.csvCell(value).startsWith('"\''));
  assert.equal(Report.csvCell('Tên "tour", Việt Nam'),'"Tên ""tour"", Việt Nam"');
});
test('SQL báo cáo loại demo mặc định, dùng thời điểm refund và không join nhân bản khoản thu',async t => {
  t.mock.method(pool,'query',async (sql,params) => { assert.match(sql,/UNION ALL/); assert.match(sql,/r.processed_at>=\?/); assert.equal((sql.match(/NOT LIKE 'DEMO-VN-%'/g) || []).length,2); assert.deepEqual(params,['2026-11-01','2026-11-06','2026-11-01','2026-11-06']); return [[]]; });
  await Report.revenue({ from: '2026-11-01',to: '2026-11-06' });
});
test('audit chỉ lưu allowlist, lỗi audit trong connection phải lan ra để rollback',async () => {
  assert.deepEqual(Audit.safeDetails({ password: 'secret',authorization: 'Bearer secret',document_number: 'secret',amount: '10.00',newStatus: 'confirmed' }),{ amount: '10.00',newStatus: 'confirmed' });
  let captured;
  const connection = { query: async (sql,params) => { captured = params; throw new Error('AUDIT_FAILED'); } };
  await assert.rejects(Audit.record({ action: 'payment.success',details: { password: 'secret',gateway: 'mock' } },connection),/AUDIT_FAILED/);
  assert.ok(!captured.join('').includes('secret'));
});
