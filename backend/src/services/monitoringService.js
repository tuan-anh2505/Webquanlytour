const fs = require('node:fs/promises');
const path = require('node:path');
const directory = path.resolve(__dirname, '../../.artifacts/logs');
const metrics = { requests: 0, serverErrors: 0, rejected: 0, totalMs: 0, logWriteFailures: 0, recentErrors: [] };
let pending = Promise.resolve();
/** Log lỗi cấu trúc, hàng đợi ghi tuần tự và giới hạn 5 MiB/ngày; không lưu request body/header. */
function recordError(event) {
  const safe = { at: new Date().toISOString(), requestId: /^[\da-f-]{36}$/i.test(event.requestId || '') ? event.requestId : undefined, method: String(event.method || '').slice(0,10), route: String(event.route || 'background').slice(0,100), status: event.status || 500, code: /^[\w.-]{1,60}$/.test(event.code || '') ? event.code : 'INTERNAL_ERROR' };
  metrics.recentErrors.unshift(safe); metrics.recentErrors.length = Math.min(metrics.recentErrors.length,20);
  pending = pending.then(async () => {
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const filename = path.join(directory, safe.at.slice(0,10) + '.ndjson');
    const stat = await fs.stat(filename).catch(() => null);
    if (!stat || stat.size < 5 * 1024 * 1024) await fs.appendFile(filename, JSON.stringify(safe) + '\n', { mode: 0o600 });
  }).catch(() => { metrics.logWriteFailures++; });
  return pending;
}
/** Theo dõi HTTP trong tiến trình; đường dẫn log lấy từ mẫu route để tránh ghi dữ liệu URL tùy ý. */
function observe(req, res, next) {
  const started = performance.now();
  res.once('finish', () => {
    metrics.requests++; metrics.totalMs += performance.now() - started;
    if (res.statusCode >= 400 && res.statusCode < 500) metrics.rejected++;
    if (res.statusCode >= 500) { metrics.serverErrors++; void recordError({ requestId: req.requestId, method: req.method, route: typeof req.route?.path === 'string' ? req.route.path : '[unmatched]', status: res.statusCode, code: req.errorCode }); }
  });
  next();
}
/** Trả số liệu vận hành hữu hạn, không có env, filesystem path hay nội dung log tùy ý. */
function snapshot() { return { requests: metrics.requests, serverErrors: metrics.serverErrors, rejected: metrics.rejected, averageMs: metrics.requests ? Math.round(metrics.totalMs / metrics.requests) : 0, logWriteFailures: metrics.logWriteFailures, recentErrors: [...metrics.recentErrors], uptimeSeconds: Math.floor(process.uptime()), memoryMiB: Math.round(process.memoryUsage().rss / 1048576), monitoring: 'local-process' }; }
module.exports = { observe, recordError, snapshot, flush: () => pending };
