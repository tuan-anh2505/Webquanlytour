import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConsultationEvents } from '../src/services/consultationEvents.js';

const encoder = new TextEncoder();

test('luồng ghép gói bị tách giữa ký tự tiếng Việt và xử lý heartbeat', async () => {
  const first = { id: '42', status: 'pending', messages: [] };
  const second = { ...first, messages: [{ id: '1', author: 'staff', message: 'Chào bạn. Tôi sẽ kiểm tra.' }] };
  const bytes = encoder.encode(`event: thread\r\ndata: ${JSON.stringify({ data: first })}\r\n\r\n: heartbeat\n\nevent: thread\ndata: ${JSON.stringify({ data: second })}\n\n`);
  const stream = new ReadableStream({ start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  } });
  const snapshots = [];
  await readConsultationEvents(stream, thread => snapshots.push(thread));
  assert.deepEqual(snapshots, [first, second]);
  assert.equal(stream.locked, false);
});

test('khóa khách bị thu hồi dừng nhận sự kiện và giải phóng luồng', async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(encoder.encode('event: unavailable\ndata: {"status":404}\n\n')); },
    cancel() { cancelled = true; },
  });
  await assert.rejects(readConsultationEvents(stream, assert.fail), { status: 404 });
  assert.equal(cancelled, true);
  assert.equal(stream.locked, false);
});
