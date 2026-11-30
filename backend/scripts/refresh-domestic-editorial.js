const pool = require('../src/config/db');
const { createBackup, verifyBackup } = require('../src/services/backupService');
const tours = require('../data/domestic-demo');
const editorial = require('../data/domestic-editorial');

const seedLock = 'webquanlytour:seed-domestic-v1';
const openScheduleNote = '[DEMO-VN] Không phải chuyến đang bán thực tế.';

/** Giữ nguyên văn bản seed đời đầu để so sánh chính xác từng trường trước khi sửa. */
function legacyTourFields(item) {
  return {
    description: `${item.summary}\n\n${item.highlights}\n\n[Dữ liệu demo] Lịch trình và mức giá được biên soạn cho website trình diễn. Không phải xác nhận dịch vụ đang được mở bán. Ảnh minh họa điểm đến, không cam kết mùa cảnh quan hoặc loại phòng/tàu cụ thể.`,
    included_services: 'Xe di chuyển theo lịch trình\nLưu trú theo chương trình mẫu\nHướng dẫn viên và các bữa ăn theo lịch điều hành\nGiá và dịch vụ chỉ dùng để thử nghiệm',
    excluded_services: 'Vé máy bay đến điểm đón\nChi tiêu cá nhân\nDịch vụ ngoài chương trình\nCác khoản không nêu ở phần bao gồm',
    cancellation_policy: 'Chính sách demo: hủy trước giờ khởi hành qua tài khoản; khoản thanh toán mock sẽ tạo yêu cầu hoàn thử nghiệm. Không có giao dịch ngân hàng thật.'
  };
}

function legacyArticleFields(item) {
  return {
    title: item.article,
    summary: 'Gợi ý chuẩn bị và trải nghiệm ' + item.place + ' cho chuyến đi trong nước của bạn.',
    content: '[Bài viết demo do dự án biên soạn]\n\n' + item.tips + '\n\nCác thông tin cụ thể về dịch vụ, lịch trình và giá cần được xác nhận ở thời điểm đặt tour. Ảnh minh họa điểm đến; xem tác giả và giấy phép tại mục Nguồn ảnh.',
    meta_title: item.article,
    meta_description: item.summary
  };
}

function legacyScheduleFields(item) {
  return {
    meeting_point: `Điểm đón tại ${item.origin} (demo)`,
    transport_info: 'Xe du lịch theo nhóm · Thông tin demo',
    accommodation_info: 'Lưu trú theo chương trình mẫu; điều hành xác nhận trước chuyến đi.',
    customer_instructions: 'Có mặt trước 30 phút. Mang giấy tờ cá nhân và hành lý gọn nhẹ. Đây là lịch khởi hành demo.',
    notes: openScheduleNote
  };
}

/** Chỉ cập nhật các trường trùng nguyên văn với giá trị seed. Bảng và điều kiện do script định nghĩa. */
async function refresh(connection, counts, table, where, params, previous, next, apply) {
  const fields = Object.keys(previous);
  const [rows] = await connection.query(
    `SELECT id, ${fields.join(', ')} FROM ${table} WHERE ${where}${apply ? ' FOR UPDATE' : ''}`,
    params
  );
  for (const row of rows) {
    const changes = fields.filter(field => row[field] === previous[field] && row[field] !== next[field]);
    if (!changes.length) continue;
    if (apply) {
      await connection.query(
        `UPDATE ${table} SET ${changes.map(field => `${field} = ?`).join(', ')} WHERE id = ?`,
        [...changes.map(field => next[field]), row.id]
      );
    }
    counts[table]++;
  }
  return rows;
}

async function refreshEditorial(connection, apply) {
  const counts = { tours: 0, tour_itineraries: 0, tour_schedules: 0, articles: 0, categories: 0, company_profile: 0 };
  const update = (...args) => refresh(connection, counts, ...args, apply);
  for (const item of tours) {
    const [tour] = await update('tours', 'slug = ?', ['demo-vn-' + item.slug], legacyTourFields(item), editorial.tourFields(item));
    if (tour) {
      for (let index = 0; index < item.itinerary.length; index++) {
        const label = index === 0 ? 'Bắt đầu hành trình' : index === item.days - 1 ? 'Mang kỷ niệm về nhà' : 'Khám phá điểm đến';
        await update(
          'tour_itineraries', 'tour_id = ? AND day_number = ?', [tour.id, index + 1],
          { title: `Ngày ${index + 1} · ${label}` }, { title: editorial.dayTitles[item.slug][index] }
        );
      }
      await update(
        'tour_schedules', 'tour_id = ? AND BINARY notes = BINARY ?', [tour.id, openScheduleNote],
        legacyScheduleFields(item), editorial.scheduleFields(item)
      );
    }
    if (item.article) {
      await update('articles', 'slug = ?', ['demo-vn-cam-nang-' + item.key], legacyArticleFields(item), editorial.articleFields(item.key));
    }
  }
  for (const [key, description] of Object.entries(editorial.categoryDescriptions)) {
    await update(
      'categories', 'slug = ?', ['demo-vn-' + key],
      { description: 'Bộ sưu tập hành trình Việt Nam · Dữ liệu demo' }, { description }
    );
  }
  await update('company_profile', 'id = 1 AND company_name = ?', ['Hành Trình Travel'], {
    email: 'hello@example.invalid',
    address: 'Việt Nam · Website trình diễn',
    introduction: 'Cùng khám phá những miền đất Việt. Nội dung, giá, lịch và đánh giá có nhãn demo dùng để trải nghiệm website, cần thay bằng dữ liệu kinh doanh trước khi vận hành.'
  }, editorial.companyFields);
  return counts;
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Chỉ cập nhật nội dung seed trong môi trường phát triển.');
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--apply')) throw new Error('Dùng npm run refresh:domestic hoặc npm run refresh:domestic -- --apply.');
  const apply = args[0] === '--apply';
  if (!apply) {
    console.log(JSON.stringify({ preview: await refreshEditorial(pool, false) }, null, 2));
    return;
  }

  const connection = await pool.getConnection();
  try {
    const [[lock]] = await connection.query('SELECT GET_LOCK(?, 10) AS acquired', [seedLock]);
    if (Number(lock.acquired) !== 1) throw new Error('Một tiến trình cập nhật nội dung khác đang chạy.');
    const preview = await refreshEditorial(connection, false);
    if (Object.values(preview).every(count => count === 0)) {
      console.log(JSON.stringify({ updated: preview }, null, 2));
      return;
    }

    const backup = await createBackup();
    await verifyBackup(backup.filename);
    console.log('Backup đã xác minh: ' + backup.filename);
    await connection.beginTransaction();
    const updated = await refreshEditorial(connection, true);
    await connection.commit();
    console.log(JSON.stringify({ updated }, null, 2));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    try {
      await connection.query('SELECT RELEASE_LOCK(?)', [seedLock]);
    } finally {
      connection.release();
    }
  }
}

main().catch(error => {
  console.error(error.code || error.message);
  process.exitCode = 1;
}).finally(() => pool.end());
