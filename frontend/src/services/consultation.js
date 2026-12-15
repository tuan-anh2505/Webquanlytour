export const consultationTopics = Object.freeze({
  tour: 'Tư vấn tour',
  group: 'Báo giá tour đoàn',
  combo: 'Tư vấn combo',
  visa: 'Tư vấn visa',
});

export const consultationStatuses = Object.freeze({ pending: 'Chờ xử lý', handled: 'Đã xử lý' });

export const CONSULTATION_REPLY_MAX_LENGTH = 1500;

/** Giữ khóa truy cập trong fragment để trình duyệt không gửi khóa cùng URL. */
export function buildConsultationThreadPath(id, key) {
  const path = `/tu-van/${encodeURIComponent(id)}`;
  return key ? `${path}#key=${encodeURIComponent(key)}` : path;
}

export function readConsultationThreadKey(fragment) {
  if (typeof fragment !== 'string' || fragment.length !== 48) return '';
  return /^#key=([A-Za-z0-9_-]{43})$/.exec(fragment)?.[1] || '';
}
