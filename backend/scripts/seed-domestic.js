const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const pool = require('../src/config/db');
const { createBackup, verifyBackup } = require('../src/services/backupService');
const tours = require('../data/domestic-demo');
const editorial = require('../data/domestic-editorial');
const fs = require('node:fs/promises');
const path = require('node:path');

/** Insert có tham số; gọi chỉ với tên bảng/khóa cố định trong source, không nhận SQL từ người dùng. */
async function insert(connection, table, data) {
  const fields = Object.keys(data);
  const [result] = await connection.query(`INSERT INTO \`${table}\` (${fields.map(key => `\`${key}\``).join(',')}) VALUES (${fields.map(() => '?').join(',')})`, Object.values(data));
  return String(result.insertId);
}
/** Seed cộng thêm theo slug/email dành riêng demo; tuyệt đối không UPDATE/DELETE nội dung hiện có. */
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Chỉ nhập demo trong môi trường phát triển.');
  const credits = JSON.parse(await fs.readFile(path.resolve(__dirname, '../../frontend/public/image-credits.json'), 'utf8'));
  for (const item of credits) await fs.access(path.resolve(__dirname, '../../frontend/public' + item.image));
  const backup = await createBackup(); await verifyBackup(backup.filename);
  console.log('Backup đã xác minh: ' + backup.filename);
  const connection = await pool.getConnection(), added = { tours: 0, schedules: 0, images: 0, itineraries: 0, articles: 0, reviews: 0, bookings: 0, customers: 0 };
  try {
    const [[lock]] = await connection.query("SELECT GET_LOCK('webquanlytour:seed-domestic-v1',10) AS acquired");
    if (Number(lock.acquired) !== 1) throw new Error('Một tiến trình seed khác đang chạy.');
    await connection.beginTransaction();
    const [[admin]] = await connection.query("SELECT id FROM users WHERE role='admin' AND status='active' ORDER BY id LIMIT 1");
    if (!admin) throw new Error('Cần có Admin hoạt động để gắn tác giả bài viết.');
    const [[clock]] = await connection.query("SELECT DATE_FORMAT(CURRENT_DATE,'%Y-%m-%d') AS today");
    const at = (offset, hour = '07:00:00') => new Date(Date.parse(clock.today + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0,10) + ' ' + hour;
    const [[company]] = await connection.query('SELECT id FROM company_profile LIMIT 1');
    if (!company) await insert(connection, 'company_profile', { id: 1, company_name: 'Hành Trình Travel', ...editorial.companyFields });
    const customers = [];
    for (let i = 0; i < 3; i++) {
      const email = `demo.vn.${i + 1}@example.invalid`;
      const [[found]] = await connection.query('SELECT id,role,full_name FROM users WHERE email=?', [email]);
      if (found && (found.role !== 'customer' || !found.full_name.endsWith('(demo)'))) throw new Error('Email demo bị trùng tài khoản khác; dừng để bảo toàn dữ liệu.');
      let id = found?.id;
      if (!id) { id = await insert(connection, 'users', { email, password_hash: await bcrypt.hash(crypto.randomBytes(48).toString('hex'),12), full_name: ['Minh Anh (demo)', 'Quang Huy (demo)', 'Thu Hà (demo)'][i], role: 'customer', status: 'active' }); added.customers++; }
      customers.push({ id, email, name: ['Minh Anh (demo)', 'Quang Huy (demo)', 'Thu Hà (demo)'][i] });
    }
    for (const [index, item] of tours.entries()) {
      const slug = 'demo-vn-' + item.slug;
      const [[found]] = await connection.query('SELECT id FROM tours WHERE slug=?', [slug]);
      if (found) continue; // Giữ nguyên cả các chỉnh sửa Admin đã làm trên tour demo.
      const categoryKey = editorial.categoryKeys[item.category];
      const categorySlug = 'demo-vn-' + categoryKey;
      let [[category]] = await connection.query('SELECT id FROM categories WHERE slug=?', [categorySlug]);
      if (!category) category = { id: await insert(connection, 'categories', { name: item.category, slug: categorySlug, description: editorial.categoryDescriptions[categoryKey] }) };
      const tourId = await insert(connection, 'tours', { category_id: category.id, title: item.title, slug, tour_type: 'domestic', summary: item.summary, highlights: item.highlights, ...editorial.tourFields(item), base_price: item.price, child_price: Math.round(item.price * .75), infant_price: 200000, departure_location: item.origin, destination: item.place, duration_days: item.days, duration_nights: item.days - 1, status: 'active', meta_title: item.title, meta_description: item.summary, created_by: admin.id }); added.tours++;
      for (const [i, key] of [item.key, item.key + '-2'].entries()) { const image = credits.find(credit => credit.key === key); if (!image) throw new Error('Thiếu ảnh ' + key); await insert(connection, 'tour_images', { tour_id: tourId, image_url: image.image, alt_text: `${item.place} · ${image.author.trim()} · ${image.license}`, sort_order: i, is_featured: i === 0 ? 1 : 0 }); added.images++; }
      for (const [i, text] of item.itinerary.entries()) { await insert(connection, 'tour_itineraries', { tour_id: tourId, day_number: i + 1, title: editorial.dayTitles[item.slug][i], content: text }); added.itineraries++; }
      for (const offset of [7 + index, 21 + index, 42 + index]) { await insert(connection, 'tour_schedules', { tour_id: tourId, departure_date: at(offset), return_date: at(offset + item.days - 1, '18:00:00'), meeting_time: at(offset, '06:30:00'), ...editorial.scheduleFields(item), max_capacity: 24 + index % 3 * 6, booked_seats: 0, status: 'open' }); added.schedules++; }
      const pastOffset = -10 - index * 2;
      const pastId = await insert(connection, 'tour_schedules', { tour_id: tourId, departure_date: at(pastOffset - item.days), return_date: at(pastOffset, '18:00:00'), max_capacity: 30, booked_seats: 2, status: 'closed', notes: '[DEMO-VN] Chuyến hoàn thành dùng minh họa đánh giá.' }); added.schedules++;
      for (let i = 0; i < 2; i++) {
        const customer = customers[(index + i) % customers.length], code = `DEMO-VN-${item.slug.slice(0,22)}-${i + 1}`;
        const bookingId = await insert(connection, 'bookings', { booking_code: code, customer_id: customer.id, schedule_id: pastId, contact_name: customer.name, contact_email: customer.email, contact_phone: '0000000000', seat_count: 1, subtotal: item.price, total_price: item.price, currency: 'VND', status: 'completed', confirmed_at: at(pastOffset - item.days - 1), created_at: at(pastOffset - item.days - 2), customer_note: '[DEMO-VN] Giao dịch giả lập để kiểm thử, không phải khách hay doanh thu thật.' }); added.bookings++;
        await insert(connection, 'booking_passengers', { booking_id: bookingId, full_name: customer.name, passenger_type: 'adult', occupies_seat: 1, unit_price: item.price });
        await insert(connection, 'booking_status_history', { booking_id: bookingId, changed_by: admin.id, old_status: 'confirmed', new_status: 'completed', note: '[DEMO-VN] Nhập dữ liệu mẫu hoàn thành chuyến.', created_at: at(pastOffset, '18:00:00') });
        await insert(connection, 'payments', { booking_id: bookingId, payment_reference: 'DEMO-VN-PAY-' + bookingId, payment_gateway: 'mock', provider_transaction_id: 'demo-vn-' + bookingId, amount: item.price, currency: 'VND', status: 'success', paid_at: at(pastOffset - item.days - 1), created_at: at(pastOffset - item.days - 1) });
        await insert(connection, 'reviews', { customer_id: customer.id, tour_id: tourId, rating: i ? 4 : 5, comment: '[Đánh giá demo — không phải trải nghiệm khách thật] ' + (i ? 'Lịch trình có thời gian nghỉ, thông tin điểm hẹn dễ theo dõi. Mong có thêm lựa chọn món ăn địa phương.' : 'Hình ảnh điểm đến đẹp, lịch trình rõ ràng. Phần thông tin chuyến đi giúp dễ chuẩn bị hành lý.'), status: 'published', created_at: at(pastOffset + 1) }); added.reviews++;
      }
      if (item.article) {
        const articleSlug = 'demo-vn-cam-nang-' + item.key;
        const [[existing]] = await connection.query('SELECT id FROM articles WHERE slug=?', [articleSlug]);
        if (!existing) {
          await insert(connection, 'articles', {
            author_id: admin.id,
            slug: articleSlug,
            cover_image_url: '/images/domestic/' + item.key + '-2.jpg',
            status: 'published',
            published_at: at(-index - 1, '09:00:00'),
            ...editorial.articleFields(item.key)
          });
          added.articles++;
        }
      }
    }
    await insert(connection, 'audit_logs', { actor_id: admin.id, action: 'demo.seed', entity_type: 'system', details: JSON.stringify({ version: 1, added, backup: backup.filename }), ip_address: '127.0.0.1' });
    await connection.commit(); console.log(JSON.stringify({ added, label: 'Dữ liệu DEMO, không phải giao dịch/đánh giá thật.' }, null, 2));
  } catch (error) { await connection.rollback(); throw error; } finally { await connection.query("SELECT RELEASE_LOCK('webquanlytour:seed-domestic-v1')"); connection.release(); }
}
main().catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => pool.end());
