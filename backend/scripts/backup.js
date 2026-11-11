const pool = require('../src/config/db');
const { createBackup, verifyBackup } = require('../src/services/backupService');
/** CLI sao lưu/xác minh; chỉ in manifest và số lượng, không in dữ liệu cá nhân. */
async function main() {
  if (process.argv[2] === '--verify') { const { manifest } = await verifyBackup(process.argv[3] || ''); console.log(JSON.stringify({ verified: true, ...manifest }, null, 2)); }
  else { const manifest = await createBackup(); await verifyBackup(manifest.filename); console.log(JSON.stringify({ verified: true, ...manifest }, null, 2)); }
}
main().catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => pool.end());
