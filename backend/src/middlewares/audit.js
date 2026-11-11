const Audit = require('../models/AuditModel');
const monitor = require('../services/monitoringService');
/** Theo dõi thao tác vận hành thành công; audit nghiệp vụ tài chính được ghi riêng trong transaction. */
function auditOperations(req, res, next) {
  res.once('finish', () => {
    if (!req.user || req.auth?.portal !== 'operations' || !['POST','PATCH','PUT','DELETE'].includes(req.method) || res.statusCode >= 400) return;
    const entity = /^\/api\/manage\/([a-z-]+)/.exec(req.originalUrl)?.[1] || 'operations';
    const route = typeof req.route?.path === 'string' ? req.route.path : '/';
    void Audit.record({ actorId: req.user.id, action: req.method + ' ' + entity + route, entity, entityId: /^[1-9]\d{0,19}$/.test(req.params?.id || '') ? req.params.id : null, ip: req.ip, details: { requestId: req.requestId, method: req.method, route, status: res.statusCode } }).catch(error => monitor.recordError({ requestId: req.requestId, method: 'AUDIT', route: entity, code: error.code || 'AUDIT_WRITE_FAILED' }));
  }); next();
}
module.exports = { auditOperations };
