const { runScheduledBackup } = require('../services/automaticBackupService');

/** Kiểm tra ngay lúc khởi động và mỗi giờ, chỉ tạo bản sao khi lịch đến hạn. */
function createBackupJob() {
  return require('./bookingExpiryJob').createBookingExpiryJob({
    intervalMs: 3600000,
    expire: runScheduledBackup,
    onError: error => require('../services/monitoringService').recordError({ method: 'JOB', route: 'backup', code: error.code || 'BACKUP_FAILED' })
  });
}
module.exports = { createBackupJob };
