import test from 'node:test';
import assert from 'node:assert/strict';
import { safeReturnTo, bookingPath, safeOperationsReturnTo, readResetToken } from '../src/services/navigation.js';
import { operationsLoginPath } from '../src/services/portalConfig.js';
import { initialPassengerTypes } from '../src/services/booking.js';
import { buildConsultationThreadPath, readConsultationThreadKey } from '../src/services/consultation.js';

test('đường dẫn tiếp tục chỉ chấp nhận trang nội bộ an toàn', () => {
  for (const value of ['https://example.com', '//example.com', '/\\example.com', '/login?next=/', '/register', '/\nexample.com', null]) assert.equal(safeReturnTo(value), '/account');
  assert.equal(safeReturnTo('/booking/start?tour=1&schedule=2'), '/booking/start?tour=1&schedule=2');
});

test('mã đặt lại chỉ lấy từ fragment, không nhận ký tự lạ hoặc mã trùng', () => {
  assert.equal(readResetToken('#token=header.body.signature-_'), 'header.body.signature-_');
  for (const value of [null, '?token=fixture', '#token=', '#token=a&token=b', '#token=abc%0A', '#token=abc%2Fdef', '#token=' + 'a'.repeat(2049)]) {
    assert.equal(readResetToken(value), '');
  }
  assert.equal(safeReturnTo('/reset-password#token=fixture'), '/account');
  assert.equal(safeReturnTo('/FORGOT-PASSWORD/'), '/account');
});

test('liên kết tư vấn giữ mã riêng trong fragment và giữ nguyên ID lớn', () => {
  const id = '9007199254740993';
  const key = 'ab_-' + 'x'.repeat(39);
  const url = new URL(buildConsultationThreadPath(id, key), 'https://example.test');
  assert.equal(url.pathname, '/tu-van/' + id);
  assert.equal(url.search, '');
  assert.equal(readConsultationThreadKey(url.hash), key);
  for (const invalid of ['', null, '?key=' + key, '#key=' + key + '\n', '#key=' + key + '&key=' + key, '#key=' + key.slice(1), '#key=/' + key.slice(1)]) {
    assert.equal(readConsultationThreadKey(invalid), '');
  }
});

test('đường dẫn phiếu đã lưu trong tài khoản dùng được làm đích sau đăng nhập', () => {
  const id = '9007199254740993';
  const path = buildConsultationThreadPath(id);
  assert.equal(path, '/tu-van/' + id);
  const signIn = new URL('/login?next=' + encodeURIComponent(path), 'https://example.test');
  assert.equal(safeReturnTo(signIn.searchParams.get('next')), path);
  assert.equal(signIn.hash, '');
});

test('giữ tour và lịch khởi hành sau đăng nhập mà không mất BIGINT', () => {
  const path = bookingPath('9007199254740993', '12');
  assert.equal(path, '/booking/start?tour=9007199254740993&schedule=12');
});

test('giữ lại nhóm khách đã chọn và giới hạn 30 người trên biểu mẫu', () => {
  const path = bookingPath('9007199254740993', '12', { adults: 2, children: 1, infants: 1 });
  assert.deepEqual(initialPassengerTypes(new URL(path, 'http://localhost').searchParams), ['adult', 'adult', 'child', 'infant']);
  assert.deepEqual(initialPassengerTypes(new URLSearchParams('adults=0&children=99&infants=2')), ['adult', ...Array(29).fill('child')]);
  assert.deepEqual(initialPassengerTypes(new URLSearchParams('adults=abc&children=-2')), ['adult']);
});

test('cổng vận hành chỉ quay lại khu vực quản trị', () => {
  for (const value of ['/account', '/login', 'https://example.com', '//example.com', '/administrator']) assert.equal(safeOperationsReturnTo(value), '/admin');
  assert.equal(safeOperationsReturnTo('/admin/tours?page=2'), '/admin/tours?page=2');
});

test('đường dẫn đăng nhập vận hành không nhận URL ngoài hay trùng trang khách', () => {
  assert.equal(operationsLoginPath('/staff/access-7f3'), '/staff/access-7f3');
  for (const value of ['https://evil.example', '//example.com', '/login', '/register', '/admin', '/admin/tours', '/ops?x=1']) assert.equal(operationsLoginPath(value), '/operations/sign-in');
});
