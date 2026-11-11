const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const bcrypt = require('bcrypt');
const pool = require('../src/config/db');
const service = require('../src/services/bookingService');
const Notification = require('../src/models/NotificationModel');

/** Kiểm thử khóa MySQL thật bằng fixture riêng; dọn đúng ID/slug/email vừa tạo, không chạm dữ liệu khác. */
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Không chạy fixture concurrency trên production.');
  const marker = 'qa-concurrency-' + randomUUID(), created = { tourId: null, userIds: [] };
  // Chỉ kiểm tra transaction đặt chỗ; không gửi thông báo/email tới Admin hoặc người dùng hiện hữu.
  const bookingEvent = Notification.bookingEvent; Notification.bookingEvent = async () => {};
  try {
    const hash = await bcrypt.hash(randomBytes(48).toString('hex'),12);
    for (let i = 0; i < 2; i++) { const [result] = await pool.query("INSERT INTO users (email,password_hash,full_name,role) VALUES (?,?,?,'customer')", [`${marker}-${i}@example.invalid`,hash,'QA fixture (temporary)']); created.userIds.push(String(result.insertId)); }
    const [tour] = await pool.query("INSERT INTO tours (title,slug,base_price,duration_days,status) VALUES (?, ?,100000,1,'active')", [marker,marker]); created.tourId = String(tour.insertId);
    const scheduleIds = [];
    for (const days of [30,31]) { const [result] = await pool.query("INSERT INTO tour_schedules (tour_id,departure_date,return_date,max_capacity,status) VALUES (?,DATE_ADD(CURRENT_TIMESTAMP,INTERVAL ? DAY),DATE_ADD(CURRENT_TIMESTAMP,INTERVAL ? DAY),1,'open')", [created.tourId,days,days + 1]); scheduleIds.push(String(result.insertId)); }
    const payload = id => ({ schedule_id: id, contact_name: 'QA temporary', contact_email: 'qa@example.invalid', contact_phone: '0900000000', passengers: [{ full_name: 'QA adult', passenger_type: 'adult' }] });
    const keys = [randomUUID(),randomUUID()];
    const race = await Promise.allSettled(created.userIds.map((id,index) => service.createBooking(id,payload(scheduleIds[0]),keys[index])));
    assert.equal(race.filter(result => result.status === 'fulfilled').length,1,'Một chỗ chỉ được cấp cho một khách');
    assert.equal(race.find(result => result.status === 'rejected').reason.status,409);
    const winner = race.findIndex(result => result.status === 'fulfilled'), booking = race[winner].value.booking;
    const retry = await service.createBooking(created.userIds[winner],payload(scheduleIds[0]),keys[winner]);
    assert.equal(String(retry.booking.id),String(booking.id)); assert.equal(retry.replay,true);
    await Promise.all([service.cancelBooking(booking.id,{ customerId: created.userIds[winner],reason: 'QA fixture cleanup' }),service.cancelBooking(booking.id,{ customerId: created.userIds[winner],reason: 'QA fixture cleanup' })]);
    const [[released]] = await pool.query('SELECT booked_seats FROM tour_schedules WHERE id=?',[scheduleIds[0]]); assert.equal(Number(released.booked_seats),0,'Hủy đồng thời chỉ trả chỗ một lần');
    const sharedKey = randomUUID();
    const replays = await Promise.all([service.createBooking(created.userIds[0],payload(scheduleIds[1]),sharedKey),service.createBooking(created.userIds[0],payload(scheduleIds[1]),sharedKey)]);
    assert.equal(String(replays[0].booking.id),String(replays[1].booking.id));
    const [[occupied]] = await pool.query('SELECT booked_seats FROM tour_schedules WHERE id=?',[scheduleIds[1]]); assert.equal(Number(occupied.booked_seats),1);
    const [[logs]] = await pool.query("SELECT COUNT(*) AS n FROM audit_logs a JOIN bookings b ON a.entity_type='booking' AND a.entity_id=b.id JOIN tour_schedules s ON s.id=b.schedule_id WHERE s.tour_id=?",[created.tourId]); assert.ok(Number(logs.n) >= 3);
    console.log(JSON.stringify({ passed: true, checks: ['last-seat race','retry UUID idempotent','concurrent cancel releases once','concurrent same UUID inserts once','atomic booking audit'], database: 'MySQL thật', fixture: marker }));
  } finally {
    Notification.bookingEvent = bookingEvent;
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      if (created.tourId) {
        const [[owned]] = await connection.query('SELECT slug FROM tours WHERE id=? FOR UPDATE',[created.tourId]);
        if (!owned || owned.slug !== marker) throw new Error('Không xác minh được chủ sở hữu fixture; không dọn dữ liệu.');
        const [bookings] = await connection.query('SELECT b.id FROM bookings b JOIN tour_schedules s ON s.id=b.schedule_id WHERE s.tour_id=?',[created.tourId]);
        for (const row of bookings) { await connection.query("DELETE FROM audit_logs WHERE entity_type='booking' AND entity_id=?",[row.id]); await connection.query('DELETE FROM booking_status_history WHERE booking_id=?',[row.id]); await connection.query('DELETE FROM booking_passengers WHERE booking_id=?',[row.id]); await connection.query('DELETE FROM bookings WHERE id=?',[row.id]); }
        await connection.query('DELETE FROM tour_schedules WHERE tour_id=?',[created.tourId]); await connection.query('DELETE FROM tours WHERE id=? AND slug=?',[created.tourId,marker]);
      }
      for (const [index,id] of created.userIds.entries()) await connection.query('DELETE FROM users WHERE id=? AND email=?',[id,`${marker}-${index}@example.invalid`]);
      await connection.commit(); console.log('Đã dọn các bản ghi fixture do lần kiểm thử này tạo.');
    } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  }
}
main().catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => pool.end());
