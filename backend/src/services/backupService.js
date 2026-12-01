const fs = require('node:fs/promises');
const path = require('node:path');
const zlib = require('node:zlib');
const { promisify } = require('node:util');
const crypto = require('node:crypto');
const pool = require('../config/db');
const gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const backupDirectory = path.resolve(__dirname, '../../.artifacts/backups');
const automaticBackupPattern = /^backup-auto-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{6}\.json\.gz(?:\.enc)?$/;

/** Chỉ chấp nhận tên bảng do MySQL cung cấp; không ghép tên từ HTTP vào SQL. */
function identifier(name) { if (!/^[a-zA-Z0-9_]+$/.test(name)) throw new Error('Tên bảng không hợp lệ.'); return '`' + name + '`'; }
/** Khóa riêng 32 byte dạng hex, không dùng lại khóa JWT cho backup. */
function encryptionKey() {
  const value = process.env.BACKUP_ENCRYPTION_KEY;
  if (!value) { if (process.env.NODE_ENV === 'production') throw new Error('Production cần BACKUP_ENCRYPTION_KEY.'); return null; }
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error('BACKUP_ENCRYPTION_KEY cần 64 ký tự hex.');
  return Buffer.from(value, 'hex');
}
/** Đọc snapshot nhất quán của các bảng InnoDB; không khóa ghi và không sửa database. */
async function createBackup({ automatic = false } = {}) {
  const key = encryptionKey(), connection = await pool.getConnection();
  const snapshot = { format: 'webquanlytour-backup-v1', database: process.env.DB_NAME, createdAt: new Date().toISOString(), tables: [] };
  try {
    const [tables] = await connection.query('SELECT TABLE_NAME AS name,ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE=\'BASE TABLE\' ORDER BY TABLE_NAME');
    if (tables.some(table => table.engine !== 'InnoDB')) throw new Error('Backup snapshot yêu cầu toàn bộ bảng là InnoDB.');
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    for (const table of tables) {
      const [ddl] = await connection.query('SHOW CREATE TABLE ' + identifier(table.name));
      const [rows, fields] = await connection.query('SELECT * FROM ' + identifier(table.name));
      snapshot.tables.push({ name: table.name, sql: ddl[0]['Create Table'], columns: fields.map(field => field.name), rows });
    }
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  let payload = await gzip(Buffer.from(JSON.stringify(snapshot)));
  if (key) { const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key, iv); payload = Buffer.concat([Buffer.from('WQT1'), iv, cipher.update(payload), cipher.final(), cipher.getAuthTag()]); }
  await fs.mkdir(backupDirectory, { recursive: true, mode: 0o700 });
  const filename = `backup-${automatic ? 'auto-' : ''}${snapshot.createdAt.replace(/[:.]/g, '-')}-${crypto.randomBytes(3).toString('hex')}.json.gz${key ? '.enc' : ''}`;
  const manifest = { filename, encrypted: Boolean(key), sha256: crypto.createHash('sha256').update(payload).digest('hex'), bytes: payload.length, createdAt: snapshot.createdAt, tables: snapshot.tables.map(table => ({ name: table.name, rows: table.rows.length })) };
  const payloadPath = path.join(backupDirectory, filename);
  const manifestPath = path.join(backupDirectory, filename + '.manifest.json');
  if (automatic) {
    // Chỉ công bố bản tự động sau khi đã đọc lại và kiểm tra nội dung trên đĩa.
    const file = await fs.open(payloadPath, 'wx', 0o600);
    try {
      try { await file.writeFile(payload); } finally { await file.close(); }
      await decodeBackup(await fs.readFile(payloadPath), manifest);
      manifest.source = 'automatic';
      manifest.database = snapshot.database;
      manifest.verifiedAt = new Date().toISOString();
      const metadata = await fs.open(manifestPath, 'wx', 0o600);
      try {
        try { await metadata.writeFile(JSON.stringify(manifest, null, 2)); } finally { await metadata.close(); }
      } catch (error) {
        await fs.unlink(manifestPath);
        throw error;
      }
    } catch (error) {
      await fs.unlink(payloadPath);
      throw error;
    }
  } else {
    await fs.writeFile(payloadPath, payload, { flag: 'wx', mode: 0o600 });
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });
  }
  return manifest;
}
/** Kiểm tra hash, giải mã, giải nén và đếm hàng; không thực thi câu SQL trong backup. */
async function verifyBackup(filename) {
  if (path.basename(filename) !== filename || !/^backup-[a-zA-Z0-9.-]+\.json\.gz(?:\.enc)?$/.test(filename)) throw new Error('Tên backup không hợp lệ.');
  const manifest = JSON.parse(await fs.readFile(path.join(backupDirectory, filename + '.manifest.json'), 'utf8'));
  const payload = await fs.readFile(path.join(backupDirectory, filename));
  return { manifest, snapshot: await decodeBackup(payload, manifest) };
}

/** Đọc và xác minh snapshot bằng metadata đã biết mà không phụ thuộc vị trí lưu. */
async function decodeBackup(payload, manifest) {
  if (crypto.createHash('sha256').update(payload).digest('hex') !== manifest.sha256) throw new Error('Checksum backup không khớp.');
  if (manifest.encrypted) {
    const key = encryptionKey(); if (!key) throw new Error('Cần khóa backup để xác minh.');
    if (payload.subarray(0,4).toString() !== 'WQT1') throw new Error('Header backup không hợp lệ.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, payload.subarray(4,16)); decipher.setAuthTag(payload.subarray(-16));
    payload = Buffer.concat([decipher.update(payload.subarray(16,-16)), decipher.final()]);
  }
  const snapshot = JSON.parse((await gunzip(payload)).toString('utf8'));
  if (snapshot.format !== 'webquanlytour-backup-v1' || snapshot.tables.length !== manifest.tables.length) throw new Error('Định dạng backup không hợp lệ.');
  for (const [index, table] of snapshot.tables.entries()) if (table.name !== manifest.tables[index].name || table.rows.length !== manifest.tables[index].rows) throw new Error('Số hàng backup không khớp.');
  return snapshot;
}
module.exports = { createBackup, verifyBackup, backupDirectory, automaticBackupPattern, identifier };
