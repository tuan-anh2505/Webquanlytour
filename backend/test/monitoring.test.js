const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { EventEmitter } = require('node:events');
const monitor = require('../src/services/monitoringService');
test('giám sát đếm HTTP, log route mẫu và không chứa body/header/URL query',async t => {
  const writes = []; t.mock.method(fs,'mkdir',async () => {}); t.mock.method(fs,'stat',async () => { throw new Error('new'); }); t.mock.method(fs,'appendFile',async (file,line) => writes.push(line));
  const req = { method: 'GET',requestId: 'ad6b6483-35c4-4fb4-bcee-a5a58cf1be01',originalUrl: '/api?token=SECRET',body: { password: 'SECRET' },headers: { authorization: 'SECRET' },route: { path: '/reports/revenue' },errorCode: 'ER_ACCESS_DENIED_ERROR' }, res = new EventEmitter(); res.statusCode = 500;
  const before = monitor.snapshot(); monitor.observe(req,res,() => {}); res.emit('finish'); await monitor.flush();
  assert.equal(monitor.snapshot().serverErrors,before.serverErrors + 1); assert.equal(writes.length,1); assert.ok(!writes[0].includes('SECRET')); assert.match(writes[0],/reports\/revenue/);
});
test('vượt giới hạn file log thì bỏ ghi, danh sách lỗi trong RAM hữu hạn',async t => {
  let writes = 0; t.mock.method(fs,'mkdir',async () => {}); t.mock.method(fs,'stat',async () => ({ size: 6 * 1024 * 1024 })); t.mock.method(fs,'appendFile',async () => writes++);
  for (let i = 0; i < 25; i++) await monitor.recordError({ method: 'JOB',route: 'backup',code: 'ERROR' });
  assert.equal(writes,0); assert.equal(monitor.snapshot().recentErrors.length,20);
});
