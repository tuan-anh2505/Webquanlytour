const mysql = require('mysql2/promise');
const pool = require('../src/config/db');
const { verifyBackup, identifier } = require('../src/services/backupService');
/** Phục hồi chỉ vào database rỗng do người vận hành tạo riêng; không DROP/TRUNCATE database hiện hữu. */
async function main() {
  const [filename, flag, target] = process.argv.slice(2);
  if (flag !== '--empty-target' || !/^[a-zA-Z0-9_]+$/.test(target || '') || target.toLowerCase() === (process.env.DB_NAME || '').toLowerCase()) throw new Error('Dùng: npm run backup:restore -- <file> --empty-target <database_rong_khac_DB_NAME>');
  const { snapshot } = await verifyBackup(filename);
  const connection = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: target, multipleStatements: false, timezone: '+07:00' });
  try {
    const [tables] = await connection.query('SHOW FULL TABLES');
    if (tables.length) throw new Error('Database đích phải rỗng hoàn toàn. Không ghi đè bảng hiện hữu.');
    await connection.query("SET SESSION time_zone='+07:00'");
    await connection.query('SET SESSION FOREIGN_KEY_CHECKS=0');
    for (const table of snapshot.tables) {
      identifier(table.name); table.columns.forEach(identifier);
      if (!table.sql.startsWith('CREATE TABLE ' + identifier(table.name) + ' (')) throw new Error('DDL trong backup không đúng bảng.');
      await connection.query(table.sql);
    }
    await connection.beginTransaction();
    for (const table of snapshot.tables) {
      for (const row of table.rows) {
        const values = table.columns.map(column => { const value = row[column]; return value && typeof value === 'object' ? value.type === 'Buffer' ? Buffer.from(value.data) : JSON.stringify(value) : value; });
        await connection.query(`INSERT INTO ${identifier(table.name)} (${table.columns.map(identifier).join(',')}) VALUES (${values.map(() => '?').join(',')})`, values);
      }
    }
    await connection.commit();
    for (const table of snapshot.tables) { const [[count]] = await connection.query('SELECT COUNT(*) AS n FROM ' + identifier(table.name)); if (Number(count.n) !== table.rows.length) throw new Error('Số hàng sau phục hồi không khớp.'); }
    console.log(JSON.stringify({ restored: true, target, tables: snapshot.tables.length, rows: snapshot.tables.reduce((sum,table) => sum + table.rows.length,0) }));
  } catch (error) { await connection.rollback(); throw error; } finally { await connection.query('SET SESSION FOREIGN_KEY_CHECKS=1'); await connection.end(); }
}
main().catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => pool.end());
