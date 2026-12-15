import { customerApi, operationsApi } from './api.js';

const separator = /\r?\n\r?\n/;
const maxPendingLength = 256 * 1024;
const unavailableMessages = {
  401: 'Phiên đăng nhập đã hết hạn.',
  403: 'Bạn không có quyền truy cập phiếu tư vấn.',
  404: 'Liên kết hoặc phiếu tư vấn không còn khả dụng.',
};

function decodeEvent(frame, onThread) {
  let event;
  const data = [];
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
  }
  if (event === 'unavailable') {
    const status = data.length ? JSON.parse(data.join('\n'))?.status : 404;
    const message = unavailableMessages[status] || unavailableMessages[404];
    throw Object.assign(new Error(message), { status: Object.hasOwn(unavailableMessages, status) ? Number(status) : 404 });
  }
  if (event === 'thread') {
    const { data: thread } = JSON.parse(data.join('\n'));
    if (!Array.isArray(thread?.messages)) throw new Error('Máy chủ trả dữ liệu trao đổi không hợp lệ.');
    onThread(thread);
  }
}

/** Đọc các sự kiện UTF-8 dù mạng chia một tin thành nhiều gói hoặc gộp nhiều tin. */
export async function readConsultationEvents(stream, onThread, onChunk = () => {}) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      onChunk();
      pending += decoder.decode(value, { stream: true });
      let match = separator.exec(pending);
      while (match) {
        decodeEvent(pending.slice(0, match.index), onThread);
        pending = pending.slice(match.index + match[0].length);
        match = separator.exec(pending);
      }
      if (pending.length > maxPendingLength) throw new Error('Dữ liệu cập nhật trao đổi vượt quá giới hạn.');
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Liên kết khách dùng khóa trong JSON, còn cuộc trao đổi của tài khoản dùng JWT đúng cổng. */
export async function subscribeConsultation({ id, accessKey, operations, signal, onThread }) {
  if (signal.aborted) return;
  const connection = new AbortController();
  const abort = () => connection.abort();
  const portal = operations ? 'operations' : 'customer';
  const client = operations ? operationsApi : customerApi;
  const path = `${operations ? '/manage' : ''}/consultations/${encodeURIComponent(id)}/events`;
  const guest = !operations && Boolean(accessKey);
  const options = guest ? { method: 'POST', body: { key: accessKey }, withSession: false } : {};
  let timer;
  function resetTimeout() {
    clearTimeout(timer);
    timer = setTimeout(abort, 45_000);
  }
  signal.addEventListener('abort', abort, { once: true });
  resetTimeout();
  try {
    const stream = await client.stream(path, { ...options, signal: connection.signal });
    try {
      await readConsultationEvents(stream, onThread, resetTimeout);
    } catch (error) {
      if (!guest && error.status === 401 && !connection.signal.aborted) {
        window.dispatchEvent(new Event(`auth:expired:${portal}`));
      }
      throw error;
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
