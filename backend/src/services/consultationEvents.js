const HEARTBEAT_MS = 15_000;
const LEASE_MS = 120_000;
const MAX_CONNECTIONS = 200;
const MAX_PER_IP = 16;

const rooms = new Map();
const connectionsByIp = new Map();
let connectionCount = 0;
let closing = false;

/** Gọi sau khi MySQL đã commit. Mỗi kết nối tự đọc lại phiếu theo quyền của mình. */
function notify(id) {
  for (const peer of rooms.get(id) || []) peer.update();
}

/** Đăng ký trước khi đọc để không bỏ qua thay đổi trong lúc tải lịch sử đầu tiên. */
async function open(req, res, id, snapshot) {
  if (res.destroyed || res.writableEnded) return;
  if (closing) throw Object.assign(new Error('Dịch vụ cập nhật đang khởi động lại.'), { status: 503 });
  const ip = req.ip || req.socket.remoteAddress;
  const ipCount = connectionsByIp.get(ip) || 0;
  if (connectionCount >= MAX_CONNECTIONS || ipCount >= MAX_PER_IP) {
    res.set('Retry-After', '10');
    throw Object.assign(new Error('Đang có quá nhiều kết nối tư vấn. Hãy thử lại sau.'), { status: 429 });
  }

  const peers = rooms.get(id) || new Set();
  let closed = false;
  let reading = false;
  let dirty = true;
  let waitingForDrain = false;
  const peer = { update, end };

  peers.add(peer);
  rooms.set(id, peers);
  connectionsByIp.set(ip, ipCount + 1);
  connectionCount++;
  res.once('close', cleanup);
  res.on('drain', drained);
  const lease = setTimeout(end, LEASE_MS);
  const heartbeat = setInterval(() => {
    if (res.headersSent && !closed && !reading && !waitingForDrain) write(': heartbeat\n\n');
  }, HEARTBEAT_MS);
  lease.unref();
  heartbeat.unref();

  await deliver();

  function cleanup() {
    if (closed) return;
    closed = true;
    clearTimeout(lease);
    clearInterval(heartbeat);
    res.off('close', cleanup);
    res.off('drain', drained);
    peers.delete(peer);
    if (!peers.size) rooms.delete(id);
    const remaining = connectionsByIp.get(ip) - 1;
    if (remaining) connectionsByIp.set(ip, remaining);
    else connectionsByIp.delete(ip);
    connectionCount--;
  }

  function end(lastFrame) {
    if (closed) return;
    if (!res.headersSent) res.status(503);
    if (waitingForDrain) res.destroy();
    else res.end(lastFrame);
    cleanup();
  }

  function update() {
    dirty = true;
    if (res.headersSent) void deliver();
  }

  function drained() {
    waitingForDrain = false;
    void deliver();
  }

  function write(frame) {
    waitingForDrain = !res.write(frame);
  }

  async function deliver() {
    if (closed || reading || waitingForDrain) return;
    reading = true;
    try {
      while (dirty && !closed && !waitingForDrain) {
        dirty = false;
        const data = await snapshot();
        // Nếu có thay đổi khi đang đọc, chỉ đẩy ảnh chụp mới nhất.
        if (closed || dirty) continue;
        if (!res.headersSent) {
          res.status(200).set({
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store, no-transform',
            'X-Accel-Buffering': 'no',
          });
        }
        write(`event: thread\ndata: ${JSON.stringify({ data })}\n\n`);
      }
    } catch (error) {
      if (closed) return;
      if (!res.headersSent) {
        cleanup();
        throw error;
      }
      if ([401, 403, 404].includes(error.status)) {
        end(`event: unavailable\ndata: ${JSON.stringify({ status: error.status })}\n\n`);
      } else end();
    } finally {
      reading = false;
    }
  }
}

/** Dừng luồng trước khi đợi server đóng để không giữ kết nối tối đa hai phút. */
function closeAll() {
  closing = true;
  for (const peers of rooms.values()) {
    for (const peer of peers) peer.end();
  }
}

module.exports = { open, notify, closeAll };
