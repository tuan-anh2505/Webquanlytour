const common = require('./authValidator');
const tour = require('./tourValidator');

const STATUSES = ['active', 'inactive'];
const MAX_USAGE = 4294967295;

/** Chuẩn hóa mã để tra theo cùng quy tắc khi dự tính, giữ chỗ và thử lại. */
function code(value, required = true) {
  const text = common.text(value, 'promotion_code', { required, max: 50 });
  if (!text) return null;
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(text)) {
    throw common.validationError('Mã giảm giá chỉ gồm chữ cái, số, gạch nối và gạch dưới.', 'promotion_code');
  }
  return text.toUpperCase();
}

function integer(value, field, max) {
  if (!['string', 'number'].includes(typeof value) || !/^\d+$/.test(String(value))
    || Number(value) < 1 || Number(value) > max) {
    throw common.validationError(`Giá trị phải là số nguyên từ 1 đến ${max}.`, field);
  }
  return Number(value);
}

/** Mã là định danh cố định của chương trình. Chỉ đổi điều kiện của các lượt đặt mới. */
function write(body, partial = false) {
  common.objectBody(body);
  const fields = ['discount_percent', 'max_discount_amount', 'valid_from', 'valid_until', 'max_usage', 'status'];
  common.allowFields(body, partial ? fields : ['code', ...fields]);
  const data = {};
  if (!partial) data.code = code(body.code);
  if (!partial || body.discount_percent !== undefined) {
    data.discount_percent = integer(body.discount_percent, 'discount_percent', 100);
  }
  if (body.max_discount_amount !== undefined) {
    data.max_discount_amount = body.max_discount_amount === null ? null : tour.money(body.max_discount_amount, 'Mức giảm tối đa');
  }
  for (const [field, label] of [['valid_from', 'Bắt đầu'], ['valid_until', 'Kết thúc']]) {
    if (!partial || body[field] !== undefined) data[field] = tour.dateTime(body[field], label);
  }
  if (body.max_usage !== undefined) data.max_usage = body.max_usage === null ? null : integer(body.max_usage, 'max_usage', MAX_USAGE);
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw common.validationError('Trạng thái mã giảm giá không hợp lệ.', 'status');
    data.status = body.status;
  }
  if (!Object.keys(data).length) throw common.validationError('Chưa có dữ liệu cần lưu.');
  return data;
}

function validateTerms({ valid_from: start, valid_until: end, max_usage: limit, used_count: used }) {
  if (start >= end) throw common.validationError('Thời điểm kết thúc phải sau thời điểm bắt đầu.', 'valid_until');
  if (limit != null && Number(limit) < Number(used)) {
    throw common.validationError('Giới hạn lượt dùng không được thấp hơn số lượt đã dùng.', 'max_usage');
  }
}

module.exports = { STATUSES, MAX_USAGE, code, write, validateTerms };
