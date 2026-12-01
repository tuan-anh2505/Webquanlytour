const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('../src/config/db');
const backup = require('../src/services/backupService');

/** Filesystem/connection giả để kiểm tra round-trip không sao chép hay sửa database thật. */
function fixture(t,encrypted = false) {
  const files = new Map(), queries = [];
  for (const [key,value] of Object.entries({ NODE_ENV: 'development',BACKUP_ENCRYPTION_KEY: encrypted ? 'ab'.repeat(32) : '' })) { const previous = process.env[key]; process.env[key] = value; t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; }); }
  t.mock.method(fs,'mkdir',async () => {});
  t.mock.method(fs,'writeFile',async (file,data) => { assert.ok(file.startsWith(backup.backupDirectory)); files.set(file,Buffer.from(data)); });
  t.mock.method(fs,'open',async (file,flags) => {
    assert.equal(flags, 'wx');
    assert.ok(!files.has(file));
    files.set(file, Buffer.alloc(0));
    return { writeFile: async data => files.set(file, Buffer.from(data)), close: async () => {} };
  });
  t.mock.method(fs,'readFile',async (file,encoding) => { const value = files.get(file); if (!value) throw new Error('Missing fixture'); return encoding ? value.toString(encoding) : value; });
  const connection = { async query(sql) { queries.push(sql); if (sql.includes('information_schema')) return [[{ name: 'fixture',engine: 'InnoDB' }]]; if (sql.startsWith('SHOW CREATE')) return [[{ 'Create Table': 'CREATE TABLE `fixture` (`id` bigint unsigned)' }]]; if (sql.startsWith('SELECT *')) return [[{ id: '18446744073709551615',amount: '123456789.99',content: 'Tiếng Việt' }],[{ name: 'id' },{ name: 'amount' },{ name: 'content' }]]; return [[]]; }, async commit() {},async rollback() {},release() {} };
  t.mock.method(pool,'getConnection',async () => connection);
  return { files,queries,connection };
}
test('backup snapshot chỉ đọc, giữ BIGINT/DECIMAL và Unicode, verify không thực thi SQL',async t => {
  const state = fixture(t); const manifest = await backup.createBackup(); const before = state.queries.length; const { snapshot } = await backup.verifyBackup(manifest.filename);
  assert.equal(state.queries.length,before); assert.ok(state.queries.includes('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY'));
  assert.equal(snapshot.tables[0].rows[0].id,'18446744073709551615'); assert.equal(snapshot.tables[0].rows[0].content,'Tiếng Việt'); assert.equal(manifest.encrypted,false);
});
test('backup phát hiện file bị đổi và chặn đường dẫn traversal',async t => {
  const state = fixture(t), manifest = await backup.createBackup();
  state.files.set(path.join(backup.backupDirectory,manifest.filename),Buffer.from('changed'));
  await assert.rejects(backup.verifyBackup(manifest.filename),/Checksum/); await assert.rejects(backup.verifyBackup('../.env'),/không hợp lệ/);
});
test('AES-256-GCM giải mã được bằng khóa đúng và từ chối khóa khác',async t => {
  fixture(t,true); const manifest = await backup.createBackup(); assert.equal(manifest.encrypted,true); assert.equal((await backup.verifyBackup(manifest.filename)).snapshot.tables.length,1);
  process.env.BACKUP_ENCRYPTION_KEY = 'cd'.repeat(32); await assert.rejects(backup.verifyBackup(manifest.filename));
});
test('production không cho backup không mã hóa',async t => {
  fixture(t); process.env.NODE_ENV = 'production'; await assert.rejects(backup.createBackup(),/BACKUP_ENCRYPTION_KEY/);
});
test('không tạo snapshot nếu gặp bảng không dùng InnoDB',async t => {
  const state = fixture(t); state.connection.query = async () => [[{ name: 'fixture',engine: 'MyISAM' }]];
  await assert.rejects(backup.createBackup(),/InnoDB/);
});
test('bản tự động có metadata xác minh sau khi đọc lại payload',async t => {
  const { files } = fixture(t,true);
  const manifest = await backup.createBackup({ automatic: true });
  assert.match(manifest.filename, backup.automaticBackupPattern);
  assert.equal(manifest.source,'automatic');
  assert.ok(Date.parse(manifest.verifiedAt) >= Date.parse(manifest.createdAt));
  const published = JSON.parse(files.get(path.join(backup.backupDirectory,manifest.filename + '.manifest.json')));
  assert.equal(published.verifiedAt,manifest.verifiedAt);
  assert.equal((await backup.verifyBackup(manifest.filename)).snapshot.tables.length,1);
});
