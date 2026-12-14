import { useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { useServerClock } from '../../hooks/useServerClock';
import { HoldCountdown } from '../../components/BookingRecord';
import { Feedback, RequestState } from '../../components/Feedback';
import { api } from '../../services/api';
import { holdSeconds } from '../../services/booking';
import { dateTime, money } from '../../services/format';
import { findPaymentMethod, paymentMethods } from '../../services/payment';
import './checkout.css';

/** Chọn phương thức trước khi tạo giao dịch. Số tiền và quyền giữ chỗ do server kiểm tra. */
export function CheckoutPage() {
  const { id } = useParams();
  const bookingPath = '/bookings/' + encodeURIComponent(id);
  const resource = useResource(bookingPath);

  return <div className="container page-space checkout-page">
    <Link className="text-button" to={bookingPath}>Về chi tiết đặt chỗ</Link>
    <h1>Chọn phương thức thanh toán</h1>
    <RequestState resource={resource}>
      {resource.data && <CheckoutForm key={id} booking={resource.data} bookingPath={bookingPath} reload={resource.reload} />}
    </RequestState>
  </div>;
}

/** Phương thức mới chỉ có hiệu lực sau khi server thay phiên đang chờ. */
function CheckoutForm({ booking, bookingPath, reload }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const serverNow = useServerClock(booking.server_now);
  const existing = booking.payments?.find(payment => payment.status === 'processing');
  const existingMethod = findPaymentMethod(existing?.payment_method);
  const existingPath = existing ? '/payments/' + encodeURIComponent(existing.payment_reference) : null;
  const changing = Boolean(existingPath && params.get('change') === '1');
  const [method, setMethod] = useState(existingMethod?.id || '');
  const [state, setState] = useState({});
  const submitting = useRef(false);
  const checkoutAllowed = booking.status === 'pending'
    && Number(booking.total_price) > 0
    && holdSeconds(booking.hold_expires_at, serverNow) > 0;
  const choosingNewMethod = method && method !== existingMethod?.id;
  const vnpaySandbox = booking.payment_mode === 'vnpay-sandbox';
  const manualQr = booking.payment_mode === 'manual-qr';

  async function openTransfer() {
    if (submitting.current || !checkoutAllowed || booking.payment_enabled === false) return;
    submitting.current = true;
    setState({ saving: true });
    try {
      const { data } = await api.post(bookingPath + '/payments', { method: 'qr' });
      navigate('/payments/' + encodeURIComponent(data.payment_reference));
    } catch (error) {
      setState({ error: error.message });
    } finally {
      submitting.current = false;
    }
  }

  /** VNPAY hiển thị ngân hàng, thẻ và QR theo cấu hình merchant tại cổng. */
  async function openVnpay() {
    if (submitting.current || !checkoutAllowed || booking.payment_enabled === false) return;
    submitting.current = true;
    setState({ saving: true });
    try {
      const { data } = await api.post('/payments/vnpay' + bookingPath, {});
      const checkout = new URL(data.checkout_url);
      if (checkout.origin !== 'https://sandbox.vnpayment.vn' || checkout.pathname !== '/paymentv2/vpcpay.html') {
        throw new Error('Đường dẫn cổng VNPAY không hợp lệ.');
      }
      window.location.assign(checkout.href);
    } catch (error) {
      setState({ error: error.message, refreshNeeded: error.status === 409 });
      submitting.current = false;
    }
  }

  async function continueToPayment(event) {
    event.preventDefault();
    if (!choosingNewMethod || submitting.current || !checkoutAllowed || booking.payment_enabled === false || state.refreshNeeded) return;
    submitting.current = true;
    setState({ saving: true });
    try {
      const { data: payment } = existingPath
        ? await api.patch(existingPath + '/method', { method })
        : await api.post(bookingPath + '/payments', { method });
      const paymentPath = '/payments/' + encodeURIComponent(payment.payment_reference);
      // Giữ lựa chọn nếu một phiên đời cũ vừa được mở ở tab khác.
      const query = payment.payment_method ? '' : '?' + new URLSearchParams({ method });
      navigate(paymentPath + query, { replace: Boolean(existingPath) });
    } catch (error) {
      setState({ error: error.message, refreshNeeded: error.status === 409 });
    } finally {
      submitting.current = false;
    }
  }

  return <div className="checkout-grid">
    <section className="panel checkout-options" aria-label="Phương thức thanh toán">
      <Feedback {...state} />
      {!checkoutAllowed ? (
        <p>Đặt chỗ này không còn khoản thanh toán đang chờ xử lý. <Link className="text-button" to={bookingPath}>Xem trạng thái đặt chỗ</Link></p>
      ) : booking.payment_enabled === false ? (
        <p role="status">Thanh toán trực tuyến hiện chưa khả dụng.</p>
      ) : manualQr ? (
        <>
          <h2>Chuyển khoản QR</h2>
          <p>Kiểm tra tài khoản, số tiền và nội dung trên trang tiếp theo. Đặt chỗ được xác nhận sau khi công ty đối chiếu khoản tiền đã nhận.</p>
          <button className="button" type="button" onClick={openTransfer} disabled={state.saving}>{state.saving ? 'Đang mở…' : 'Xem mã QR chuyển khoản'}</button>
        </>
      ) : vnpaySandbox ? (
        <>
          <h2>VNPAY Sandbox</h2>
          <p>Chọn ngân hàng, thẻ hoặc QR sau khi chuyển sang cổng VNPAY.</p>
          <p className="checkout-mode">Môi trường kiểm thử · Không thu tiền</p>
          <button className="button" onClick={openVnpay} disabled={state.saving || state.refreshNeeded}>{state.saving ? 'Đang mở VNPAY…' : 'Tiếp tục đến VNPAY'}</button>
          {state.refreshNeeded && <p><button type="button" className="text-button" onClick={reload}>Tải lại trạng thái đặt chỗ</button></p>}
        </>
      ) : existingMethod && !changing ? (
        <>
          <h2>Tiếp tục giao dịch</h2>
          <p>Phương thức đã chọn là <strong>{existingMethod.name}</strong>.</p>
          <div className="button-row">
            <Link className="button" to={existingPath}>Tiếp tục thanh toán</Link>
            <Link className="button secondary" to={bookingPath + '/checkout?change=1'}>Đổi phương thức</Link>
          </div>
        </>
      ) : (
        <form onSubmit={continueToPayment}>
          <fieldset disabled={state.saving} className="payment-methods">
            <legend>{changing ? 'Chọn phương thức mới' : 'Phương thức khả dụng'}</legend>
            {paymentMethods.map(option => (
              <label className={`payment-method payment-method-${option.id}`} key={option.id}>
                <input type="radio" name="method" value={option.id} checked={method === option.id} onChange={() => setMethod(option.id)} required />
                <span className="payment-method-mark" aria-hidden="true">{option.mark}</span>
                <span className="payment-method-text">
                  <strong>{option.name}{option.id === existingMethod?.id && ' · Đang dùng'}</strong>
                  <span>{option.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="checkout-mode">Môi trường kiểm thử · Không thu tiền</p>
          <button className="button checkout-continue" disabled={!choosingNewMethod || state.saving || state.refreshNeeded}>
            {state.saving ? 'Đang xử lý…' : changing ? 'Xác nhận đổi phương thức' : 'Tiếp tục'}
          </button>
          {state.refreshNeeded && <button type="button" className="text-button" onClick={reload}>Tải lại trạng thái đặt chỗ</button>}
          {changing && existingMethod && !state.saving && <Link className="text-button checkout-keep-method" to={existingPath}>Giữ phương thức hiện tại</Link>}
        </form>
      )}
    </section>
    <aside className="panel checkout-summary">
      <span className="eyebrow">ĐẶT CHỖ CỦA BẠN</span>
      <h2>{booking.tour_title}</h2>
      <dl>
        <div><dt>Mã đặt chỗ</dt><dd>{booking.booking_code}</dd></div>
        <div><dt>Khởi hành</dt><dd>{dateTime(booking.departure_date, true)}</dd></div>
        <div><dt>Số chỗ</dt><dd>{booking.seat_count}</dd></div>
        <div className="checkout-total"><dt>Tổng thanh toán</dt><dd>{money(booking.total_price)}</dd></div>
      </dl>
      {booking.status === 'pending' && booking.hold_expires_at && <HoldCountdown expiresAt={booking.hold_expires_at} serverNow={booking.server_now} />}
    </aside>
  </div>;
}
