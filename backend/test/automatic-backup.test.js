const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { Readable } = require('node:stream');
const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('../src/config/db');
const backup = require('../src/services/backupService');
const { runScheduledBackup } = require('../src/services/automaticBackupService');

function fixture(t, lockAcquired = 1) {
  const env = { BACKUP_INTERVAL_HOURS: '24', BACKUP_KEEP_COUNT: '2', DB_NAME: 'fixture' };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key,process.env[key]]));
  Object.assign(process.env,env);
  t.after(() => {
    for (const [key,value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const files = new Map();
  const operations = [];
  const now = Date.parse('2026-12-01T00:00:00.000Z');
  t.mock.method(Date,'now',() => now);

  function addBackup(hoursAgo,{ manual = false, valid = true, id = 'abcdef', database = 'fixture' } = {}) {
    const createdAt = new Date(now - hoursAgo * 3600000).toISOString();
    const date = createdAt.replace(/[:.]/g,'-');
    const filename = `backup-${manual ? '' : 'auto-'}${date}-${id}.json.gz`;
    const data = Buffer.from('compressed archive');
    const sha256 = valid ? createHash('sha256').update(data).digest('hex') : '0'.repeat(64);
    const manifest = { filename, source: manual ? 'manual' : 'automatic', database, createdAt, verifiedAt: createdAt, bytes: data.length, sha256 };
    files.set(filename,data);
    files.set(filename + '.manifest.json',Buffer.from(JSON.stringify(manifest)));
    return manifest;
  }

  const read = filepath => {
    const name = path.basename(filepath);
    if (!files.has(name)) throw Object.assign(new Error('Missing fixture'),{ code:'ENOENT' });
    return files.get(name);
  };
  t.mock.method(fs,'readdir',async () => [...files.keys()].map(name => ({ name,isFile: () => true })));
  t.mock.method(fs,'readFile',async (filepath,encoding) => encoding ? read(filepath).toString(encoding) : read(filepath));
  t.mock.method(fs,'open',async filepath => ({
    createReadStream: () => Readable.from([read(filepath)]),
    close: async () => {}
  }));
  t.mock.method(fs,'lstat',async filepath => ({ isFile: () => true,size:read(filepath).length }));
  t.mock.method(fs,'unlink',async filepath => { operations.push('delete'); files.delete(path.basename(filepath)); });
  t.mock.method(backup,'createBackup',async options => {
    assert.equal(options.automatic,true);
    operations.push('create');
    return addBackup(0);
  });
  t.mock.method(pool,'getConnection',async () => ({
    query: async sql => {
      operations.push(sql);
      return [[{ acquired:lockAcquired }]];
    },
    release: () => operations.push('release')
  }));
  return { addBackup,files,operations };
}

test('giữ 2 bản tự động mới nhất sau khi ghi bản mới, giữ bản thủ công và bản không đủ điều kiện',async t => {
  const { addBackup,files,operations } = fixture(t);
  const newest = addBackup(24);
  const old = addBackup(48);
  const manual = addBackup(90,{ manual:true });
  const changed = addBackup(23,{ valid:false });
  const foreignDatabase = addBackup(120,{ database:'other' });
  const partial = addBackup(132);
  files.delete(partial.filename + '.manifest.json');
  const result = await runScheduledBackup();
  assert.ok(files.has(result.filename));
  assert.ok(files.has(newest.filename));
  assert.ok(!files.has(old.filename) && !files.has(old.filename + '.manifest.json'));
  for (const entry of [manual,changed,foreignDatabase,partial]) assert.ok(files.has(entry.filename));
  assert.ok(operations.indexOf('create') < operations.indexOf('delete'));
  assert.equal(operations.at(-1),'release');
});

test('khởi động lại trước hạn không tạo bản mới',async t => {
  const { addBackup,operations } = fixture(t);
  addBackup(3);
  assert.deepEqual(await runScheduledBackup(),{ skipped:'notDue' });
  assert.ok(!operations.includes('create'));
  assert.ok(operations.some(item => item.includes('RELEASE_LOCK')));
});

test('tiến trình không giữ khóa MySQL bỏ qua công việc sao lưu',async t => {
  const { operations } = fixture(t,0);
  assert.deepEqual(await runScheduledBackup(),{ skipped:'running' });
  assert.ok(!operations.includes('create'));
  assert.ok(!operations.some(item => item.includes('RELEASE_LOCK')));
});

test('lỗi tạo bản mới giữ mọi bản hiện có và giải phóng khóa',async t => {
  const { addBackup,files,operations } = fixture(t);
  const old = addBackup(48);
  t.mock.method(backup,'createBackup',async () => { throw new Error('Hết chỗ trống'); });
  await assert.rejects(runScheduledBackup(),/Hết chỗ trống/);
  assert.ok(files.has(old.filename));
  assert.ok(!operations.includes('delete'));
  assert.ok(operations.some(item => item.includes('RELEASE_LOCK')));
});
