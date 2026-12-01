const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('../config/db');
const { authenticateOperations, requireRoles, requirePermission } = require('../middlewares/auth');
const validate = require('../validators/siteValidator');
const Report = require('../models/ReportModel');
const Audit = require('../models/AuditModel');
const monitor = require('../services/monitoringService');
const { backupDirectory } = require('../services/backupService');
const { getBackupPolicy } = require('../config/backup');
const router = express.Router();
const guard = [authenticateOperations, requireRoles('admin','staff')];
/** Báo cáo và CSV dùng chung bộ lọc đã kiểm tra; dữ liệu demo cần chọn rõ ràng. */
router.get('/reports/revenue', ...guard, requirePermission('reports.read'), async (req,res) => {
  if (Object.keys(req.query).some(key => !['from','to','scope','format'].includes(key))) throw validate.common.validationError('Bộ lọc báo cáo không được hỗ trợ.');
  const range = validate.dateRange(req.query), scope = req.query.scope || 'live';
  if (!['live','demo','all'].includes(scope) || req.query.format && req.query.format !== 'csv') throw validate.common.validationError('Phạm vi/định dạng báo cáo không hợp lệ.');
  const report = await Report.revenue(range,scope);
  if (req.query.format === 'csv') return res.set('Content-Disposition', `attachment; filename="revenue-${range.from}-${range.to}.csv"`).type('text/csv').send(Report.toCsv(report));
  res.json({ data: report });
});
router.get('/audit-logs', ...guard, requirePermission('logs.read'), async (req,res) => res.json(await Audit.list({ ...validate.list(req.query), ...validate.dateRange(req.query) })));
/** Chỉ metadata backup và health; không tải backup chứa dữ liệu cá nhân qua API. */
router.get('/system', ...guard, requirePermission('system.read'), async (req,res) => {
  let database = 'connected'; try { await pool.query('SELECT 1'); } catch { database = 'unavailable'; }
  // Dùng timestamp trong tên, kể cả khi bản định kỳ có thêm tiền tố auto.
  const datePart = name => name.replace(/^backup-(?:auto-)?/, '');
  const names = (await fs.readdir(backupDirectory).catch(() => []))
    .filter(name => /^backup-[a-zA-Z0-9.-]+\.manifest\.json$/.test(name))
    .sort((a,b) => datePart(b).localeCompare(datePart(a))).slice(0,10);
  const backups = [];
  for (const name of names) {
    try {
      const entry = JSON.parse(await fs.readFile(path.join(backupDirectory,name),'utf8'));
      backups.push({
        filename: entry.filename, createdAt: entry.createdAt, bytes: entry.bytes,
        encrypted: entry.encrypted, tables: entry.tables.length,
        source: entry.source === 'automatic' ? 'automatic' : 'manual'
      });
    } catch {}
  }
  const backupPolicy = getBackupPolicy();
  res.status(database === 'connected' ? 200 : 503).json({ data: {
    ...monitor.snapshot(), database, backups, backupPolicy,
    environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
    paymentMode: require('../config/payment').getPaymentConfig().mode,
    mailMode: process.env.EMAIL_MODE || 'file',
    backupSchedule: backupPolicy.intervalHours
      ? `Mỗi ${backupPolicy.intervalHours} giờ, giữ ${backupPolicy.keepCount} bản tự động gần nhất`
      : 'Chạy thủ công bằng CLI'
  } });
});
module.exports = router;
