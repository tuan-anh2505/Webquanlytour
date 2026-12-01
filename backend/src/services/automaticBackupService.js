const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const pool = require('../config/db');
const backup = require('./backupService');
const { getBackupPolicy } = require('../config/backup');

const manifestSuffix = '.manifest.json';
const jobLock = 'webquanlytour:auto-backup:v1';
const hourMs = 60 * 60 * 1000;

/** Chỉ đọc file thường. Bỏ qua bản sao thủ công, file dang dở, liên kết và metadata hỏng. */
async function automaticBackups() {
  const files = await fs.readdir(backup.backupDirectory, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const names = new Set(files.filter(file => file.isFile()).map(file => file.name));
  const entries = [];
  for (const filename of names) {
    if (!backup.automaticBackupPattern.test(filename) || !names.has(filename + manifestSuffix)) continue;
    const dataPath = path.join(backup.backupDirectory, filename);
    try {
      const manifest = JSON.parse(await fs.readFile(dataPath + manifestSuffix, 'utf8'));
      const createdAt = Date.parse(manifest.createdAt);
      const verifiedAt = Date.parse(manifest.verifiedAt);
      const stat = await fs.lstat(dataPath);
      if (manifest.filename === filename && manifest.source === 'automatic' && manifest.database === process.env.DB_NAME && Number.isFinite(createdAt)
          && Number.isFinite(verifiedAt) && verifiedAt >= createdAt
          && /^[a-f0-9]{64}$/.test(manifest.sha256) && stat.isFile() && stat.size === manifest.bytes) {
        entries.push(manifest);
      }
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
    }
  }
  return entries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** Dọn từng cặp cũ đã xác minh. Chỉ chạy khi bản sao mới đã ghi thành công. */
async function pruneOldBackups(keepCount, latest) {
  const previous = (await automaticBackups()).filter(entry => entry.filename !== latest.filename);
  let kept = 1;
  for (const entry of previous) {
    if (!await checksumMatches(entry)) continue;
    if (kept < keepCount) {
      kept++;
      continue;
    }
    const dataPath = path.join(backup.backupDirectory, entry.filename);
    await fs.unlink(dataPath);
    await fs.unlink(dataPath + manifestSuffix);
  }
}

/** Hash từng phần để kiểm tra bản cũ mà không đọc cả file vào RAM. */
async function checksumMatches(entry) {
  try {
    const file = await fs.open(path.join(backup.backupDirectory, entry.filename), 'r');
    try {
      const hash = createHash('sha256');
      for await (const chunk of file.createReadStream({ autoClose: false })) hash.update(chunk);
      return hash.digest('hex') === entry.sha256;
    } finally {
      await file.close();
    }
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

/** Khóa chung MySQL ngăn hai tiến trình tạo hoặc dọn cùng lúc. Lịch sống qua lần khởi động lại. */
async function runScheduledBackup() {
  const { intervalHours, keepCount } = getBackupPolicy();
  if (!intervalHours) return { skipped: 'disabled' };
  const connection = await pool.getConnection();
  try {
    const [[lock]] = await connection.query('SELECT GET_LOCK(?,0) AS acquired', [jobLock]);
    if (Number(lock.acquired) !== 1) return { skipped: 'running' };
    try {
      const [latest] = await automaticBackups();
      if (latest && Date.now() - Date.parse(latest.verifiedAt) < intervalHours * hourMs && await checksumMatches(latest)) {
        return { skipped: 'notDue' };
      }
      const manifest = await backup.createBackup({ automatic: true });
      await pruneOldBackups(keepCount, manifest);
      return { filename: manifest.filename };
    } finally {
      await connection.query('SELECT RELEASE_LOCK(?)', [jobLock]);
    }
  } finally {
    connection.release();
  }
}

module.exports = { runScheduledBackup };
