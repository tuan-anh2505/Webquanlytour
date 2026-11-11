/** Tái sử dụng scheduler hiện có; mặc định tắt và chỉ chạy khi cấu hình khoảng sao lưu. */
function createBackupJob() {
  return require('./bookingExpiryJob').createBookingExpiryJob({
    intervalMs: Number(process.env.BACKUP_INTERVAL_HOURS || 24) * 3600000,
    expire: async () => {
      const service = require('../services/backupService');
      const result = await service.createBackup(); await service.verifyBackup(result.filename);
      return { filename: result.filename };
    },
    onError: error => require('../services/monitoringService').recordError({ method: 'JOB', route: 'backup', code: error.code || 'BACKUP_FAILED' })
  });
}
module.exports = { createBackupJob };
