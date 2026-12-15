import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { api, customerApi, operationsApi, getToken, saveToken, clearLegacySession } from '../src/services/api.js';
import { subscribeConsultation } from '../src/services/consultationEvents.js';

let values, calls, events;
beforeEach(() => {
  values = new Map(); calls = []; events = [];
  global.sessionStorage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.fetch = async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ data: [] }) }; };
});

test('JWT hai cổng được lưu/xóa độc lập, phiên cũ dùng chung bị loại bỏ', () => {
  saveToken('customer-token'); saveToken('ops-token', 'operations');
  values.set('webquanlytour.token', 'legacy'); clearLegacySession();
  assert.equal(values.has('webquanlytour.token'), false);
  assert.equal(getToken(), 'customer-token'); assert.equal(getToken('operations'), 'ops-token');
  saveToken(null, 'operations');
  assert.equal(getToken(), 'customer-token'); assert.equal(getToken('operations'), null);
});

test('API khách và API quản trị không gửi lẫn token', async () => {
  saveToken('customer-token'); saveToken('ops-token', 'operations');
  await customerApi.get('/auth/me');
  await operationsApi.get('/auth/me');
  await api.get('/manage/tours');
  await api.get('/tours');
  assert.deepEqual(calls.map(call => call.url), ['/api/auth/me', '/api/operations/auth/me', '/api/manage/tours', '/api/tours']);
  assert.deepEqual(calls.map(call => call.options.headers.Authorization), ['Bearer customer-token', 'Bearer ops-token', 'Bearer ops-token', 'Bearer customer-token']);
});

test('xác minh mã khôi phục trong body và không gửi hay làm hết hạn phiên đăng nhập', async () => {
  saveToken('customer-token'); saveToken('ops-token', 'operations');
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: false, status: 401, json: async () => ({ message: 'Liên kết không hợp lệ.' }) };
  };
  const body = { token: 'fixture.restore.token' };
  await assert.rejects(customerApi.post('/auth/reset-password/verify', body, { withSession: false }), { status: 401 });
  assert.equal(calls[0].url, '/api/auth/reset-password/verify');
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(calls[0].options.body), body);
  assert.deepEqual(events, []);
  assert.equal(getToken(), 'customer-token');
  assert.equal(getToken('operations'), 'ops-token');
});

test('thiếu token vận hành không fallback sang token Customer', async () => {
  saveToken('customer-token');
  await api.get('/manage/users');
  assert.equal(calls[0].options.headers.Authorization, undefined);
});

test('tải CSV dùng token vận hành, giữ Blob và xử lý lỗi hết phiên riêng',async () => {
  saveToken('customer-token'); saveToken('ops-token','operations');
  const blob = new Blob(['CSV']);
  global.fetch = async (url,options) => { calls.push({ url,options }); return { ok: true,blob: async () => blob }; };
  assert.equal(await operationsApi.download('/manage/reports/revenue?format=csv'),blob);
  assert.equal(calls[0].options.headers.Authorization,'Bearer ops-token');
  global.fetch = async () => ({ ok: false,status: 401,json: async () => ({ message: 'Hết phiên' }) });
  await assert.rejects(operationsApi.download('/manage/reports/revenue?format=csv'),/Hết phiên/);
  assert.deepEqual(events,['auth:expired:operations']);
});

test('401 của cổng vận hành chỉ báo hết phiên vận hành', async () => {
  saveToken('customer-token'); saveToken('ops-token', 'operations');
  global.fetch = async () => ({ ok: false, status: 401, json: async () => ({ message: 'Phiên không hợp lệ.' }) });
  await assert.rejects(operationsApi.get('/auth/me'), { status: 401 });
  assert.deepEqual(events, ['auth:expired:operations']);
  assert.equal(getToken(), 'customer-token');
});

test('Idempotency-Key được gửi lại nguyên vẹn, caller không ghi đè token cổng', async () => {
  saveToken('customer-token'); saveToken('ops-token', 'operations');
  const key = '3cae9883-82a2-4ca2-b176-f975d27d001e';
  await api.post('/bookings', { schedule_id: '1' }, { headers: { 'Idempotency-Key': key, Authorization: 'Bearer ops-token' } });
  assert.equal(calls[0].options.headers['Idempotency-Key'], key);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer customer-token');
  await operationsApi.post('/manage/bookings/1/confirm', {}, { headers: { Authorization: 'Bearer customer-token' } });
  assert.equal(calls[1].options.headers.Authorization, 'Bearer ops-token');
});

test('luồng tư vấn tách khóa khách vãng lai và JWT của hai cổng', async () => {
  saveToken('customer-token'); saveToken('ops-token', 'operations');
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response('event: thread\ndata: {"data":{"id":"8","messages":[]}}\n\n', {
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });
  };
  const signal = new AbortController().signal;
  const snapshots = [];
  const onThread = thread => snapshots.push(thread);
  await subscribeConsultation({ id: '8', accessKey: 'test-only', signal, onThread });
  await subscribeConsultation({ id: '8', operations: true, signal, onThread });
  await subscribeConsultation({ id: '9007199254740993', signal, onThread });
  assert.equal(calls[0].url, '/api/consultations/8/events');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers.Accept, 'text/event-stream');
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(calls[0].options.body), { key: 'test-only' });
  assert.equal(calls[1].url, '/api/manage/consultations/8/events');
  assert.equal(calls[1].options.method, 'GET');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer ops-token');
  assert.equal(calls[2].url, '/api/consultations/9007199254740993/events');
  assert.equal(calls[2].options.method, 'GET');
  assert.equal(calls[2].options.headers.Authorization, 'Bearer customer-token');
  assert.equal(calls[2].options.body, undefined);
  assert.equal(snapshots.length, 3);
  assert.ok(snapshots.every(snapshot => snapshot.id === '8' && snapshot.messages.length === 0));
});

test('luồng tư vấn chỉ phát sự kiện hết hạn phiên cho cổng đang sử dụng', async () => {
  saveToken('customer-token');
  saveToken('ops-token', 'operations');
  global.fetch = async () => new Response('event: unavailable\ndata: {"status":401}\n\n', {
    headers: { 'Content-Type': 'text/event-stream' },
  });
  const options = { id: '8', signal: new AbortController().signal, onThread: assert.fail };
  await assert.rejects(subscribeConsultation({ ...options, operations: true }), { status: 401 });
  await assert.rejects(subscribeConsultation({ ...options, accessKey: 'test-only' }), { status: 401 });
  await assert.rejects(subscribeConsultation(options), { status: 401 });
  assert.deepEqual(events, ['auth:expired:operations', 'auth:expired:customer']);
});
