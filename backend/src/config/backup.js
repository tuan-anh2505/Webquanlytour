const DEFAULT_KEEP_COUNT = 7;

/** Số bản tự động được giữ lại. Bản sao lưu thủ công nằm ngoài chính sách này. */
function getBackupPolicy() {
  return {
    intervalHours: process.env.BACKUP_INTERVAL_HOURS ? Number(process.env.BACKUP_INTERVAL_HOURS) : null,
    keepCount: Number(process.env.BACKUP_KEEP_COUNT || DEFAULT_KEEP_COUNT)
  };
}

module.exports = { getBackupPolicy };
