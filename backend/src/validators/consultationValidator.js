const common = require('./authValidator');
const { id } = require('./tourValidator');
const site = require('./siteValidator');

const TOPICS = Object.freeze(['tour', 'group', 'combo', 'visa']);
const STATUSES = Object.freeze(['pending', 'handled']);
const MAX_MESSAGE_LENGTH = 1500;

function validateTopic(value) {
  if (!TOPICS.includes(value)) throw common.validationError('Hãy chọn chủ đề tư vấn.', 'topic');
  return value;
}

function optionalTravelDate(value) {
  const date = common.text(value, 'travel_date', { required: false, max: 10 });
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date < today) {
    throw common.validationError('Ngày dự kiến phải hợp lệ và từ hôm nay trở đi.', 'travel_date');
  }
  return date;
}

/** Chỉ thu dữ liệu cần để liên hệ và chuẩn bị tư vấn, kể cả khi khách chưa đăng nhập. */
function create(body) {
  common.objectBody(body);
  common.allowFields(body, ['topic', 'tour_id', 'full_name', 'phone', 'email', 'destination', 'group_size', 'travel_date', 'message', 'consent']);
  const topic = validateTopic(body.topic);
  const fullName = common.text(body.full_name, 'Họ tên', { max: 150 });
  const phone = common.phone(body.phone)?.replace(/[\s().-]/g, '') || null;
  const emailInput = common.text(body.email, 'email', { required: false });
  const email = emailInput ? common.email(emailInput) : null;
  if (phone && !/^\+?\d{6,20}$/.test(phone)) throw common.validationError('Số điện thoại không hợp lệ.', 'phone');
  if (!phone && !email) throw common.validationError('Cần ít nhất số điện thoại hoặc email để công ty liên hệ.');
  if (body.consent !== true) throw common.validationError('Vui lòng đồng ý để công ty liên hệ về yêu cầu này.', 'consent');
  const groupSize = body.group_size ?? null;
  if (groupSize !== null && (!Number.isSafeInteger(groupSize) || groupSize < 1 || groupSize > 1000)) {
    throw common.validationError('Số khách dự kiến phải là số nguyên từ 1 đến 1.000.', 'group_size');
  }
  return {
    topic,
    tour_id: body.tour_id == null ? null : id(body.tour_id, 'Mã tour'),
    full_name: fullName,
    phone,
    email,
    destination: common.text(body.destination, 'Điểm đến', { required: false, max: 150 }),
    group_size: groupSize,
    travel_date: optionalTravelDate(body.travel_date),
    message: common.text(body.message, 'Nội dung yêu cầu', { max: MAX_MESSAGE_LENGTH }),
  };
}

function list(query) {
  common.allowFields(query, ['page', 'limit', 'status', 'topic']);
  return { ...site.list(query, STATUSES), topic: query.topic ? validateTopic(query.topic) : '' };
}

function update(body) {
  common.objectBody(body);
  common.allowFields(body, ['status']);
  if (!STATUSES.includes(body.status)) throw common.validationError('Trạng thái yêu cầu tư vấn không hợp lệ.', 'status');
  return body.status;
}

function thread(body) {
  common.objectBody(body);
  common.allowFields(body, ['key']);
  return body.key;
}

/** Tác giả được xác định theo tuyến API. Chỉ tuyến liên kết riêng nhận thêm mã truy cập. */
function message(body, accessByKey = false) {
  common.objectBody(body);
  common.allowFields(body, accessByKey ? ['key', 'message'] : ['message']);
  return { key: body.key, message: common.text(body.message, 'Nội dung tin nhắn', { max: MAX_MESSAGE_LENGTH }) };
}

function accessLink(body) {
  common.objectBody(body);
  common.allowFields(body, ['rotate']);
  if (body.rotate !== undefined && typeof body.rotate !== 'boolean') {
    throw common.validationError('Xác nhận tạo lại liên kết không hợp lệ.', 'rotate');
  }
  return body.rotate === true;
}

module.exports = { create, list, update, thread, message, accessLink };
