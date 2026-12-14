import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { useAuth } from '../../hooks/useAuth';
import { useServerClock } from '../../hooks/useServerClock';
import { api } from '../../services/api';
import { Feedback, RequestState } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { bookingStatuses, refundStatuses, friendlyRefundReason, holdSeconds } from '../../services/booking';
import { money, dateTime } from '../../services/format';
import { findPaymentMethod, paymentGatewayLabel, paymentStatusLabel } from '../../services/payment';

/** Đọc giao dịch của đúng phiên rồi xác nhận qua bộ mô phỏng đã có. */
export function PaymentPage({ manage = false }) {
  const { reference } = useParams();
  const base = (manage ? '/manage/payments/' : '/payments/') + encodeURIComponent(reference);
  const resource = useResource(base);
  const payment = resource.data;
  const bookingPath = payment?.booking_id ? '/bookings/' + payment.booking_id : '/bookings';

  return <div className={manage ? '' : 'container narrow page-space'}>
    <Link className="text-button" to={manage ? '/admin/payments' : bookingPath}>
      {manage ? 'Về danh sách giao dịch' : 'Về đặt chỗ của bạn'}
    </Link>
    <div className="page-heading">
      <h1>{manage ? 'Chi tiết giao dịch' : 'Thanh toán'}</h1>
      <button className="button small secondary" onClick={resource.reload}>Làm mới</button>
    </div>
    <RequestState resource={resource}>
      {payment && <PaymentRecord key={reference} payment={payment} manage={manage} base={base} reload={resource.reload} />}
    </RequestState>
  </div>;
}

function PaymentRecord({ payment, manage, base, reload }) {
  const { can } = useAuth();
  const [params] = useSearchParams();
  const [state, setState] = useState({});
  const [refunding, setRefunding] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [result, setResult] = useState(null);
  const submitting = useRef(false);
  // Sau webhook, hiển thị bản ghi server vừa trả về. Khi làm mới trang sẽ đọc lại API.
  const current = result || payment;
  const simulated = current.payment_gateway === 'mock';
  const manualQr = current.payment_gateway === 'manual-qr';
  const vnpaySandbox = current.payment_gateway === 'vnpay-sandbox';
  const legacyMethod = simulated && !manage ? params.get('method') : null;
  const method = findPaymentMethod(current.payment_method || legacyMethod);
  const booking = current.booking;
  const bookingPath = (manage ? '/admin/bookings/' : '/bookings/') + current.booking_id;
  const serverNow = useServerClock(current.server_now);
  const holdOpen = holdSeconds(booking?.hold_expires_at, serverNow) > 0;
  const pending = !manage && simulated && current.status === 'processing' && booking?.status === 'pending';
  const canMockPay = pending && current.mode === 'mock' && holdOpen;
  const canRefund = manage && can('payments.write') && current.mode === 'mock' && simulated
    && current.status === 'success'
    && current.refunds?.some(refund => refund.status === 'requested');
  const canReconcile = manage && can('payments.reconcile') && manualQr && current.status === 'processing';

  async function reconcile(event) {
    event.preventDefault();
    if (!canReconcile || submitting.current) return;
    submitting.current = true;
    const fields = new FormData(event.currentTarget);
    setState({ saving: true });
    try {
      const { data } = await api.post(base + '/reconcile', {
        bank_transaction_id: fields.get('bank_transaction_id'),
        amount: fields.get('amount').trim(),
        verified: fields.get('verified') === 'on'
      });
      setResult(data);
      setReconciling(false);
      setState({ success: 'Đã ghi nhận khoản tiền thực nhận.' });
    } catch (error) {
      setState({ error: error.message });
    } finally {
      submitting.current = false;
    }
  }

  /** Server xác minh và ghi nhận kết quả trước khi hiển thị trạng thái mới. */
  async function simulate(outcome) {
    if (!canMockPay || !method || submitting.current) return;
    submitting.current = true;
    setState({ saving: true });
    try {
      const { data } = await api.post(base + '/simulate', { outcome });
      setResult(data);
      setState({});
    } catch (error) {
      setState({ error: error.message });
      if (error.status === 409) reload();
    } finally {
      submitting.current = false;
    }
  }

  /** Người vận hành chỉ xử lý yêu cầu hoàn tiền của cổng kiểm thử. */
  async function refund(event) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const reason = new FormData(event.currentTarget).get('reason');
    setState({ saving: true });
    try {
      const { data } = await api.post(base + '/refund', { reason });
      setResult(data);
      setRefunding(false);
      setState({ success: 'Đã ghi nhận hoàn tiền trong môi trường kiểm thử.' });
    } catch (error) {
      setState({ error: error.message });
    } finally {
      submitting.current = false;
    }
  }

  return <>
    <Feedback {...state} />
    <section className="panel">
      {(simulated || vnpaySandbox) && <p className="checkout-mode">Môi trường kiểm thử · Không thu tiền</p>}
      <h2>{manualQr ? 'Chuyển khoản QR' : method?.name || paymentGatewayLabel(current.payment_gateway) || 'Thông tin thanh toán'}</h2>
      <div className="payment-amount">{money(current.amount)}</div>
      <dl className="profile-details">
        <div><dt>Mã giao dịch</dt><dd className="payment-reference">{current.payment_reference}</dd></div>
        <div><dt>Giao dịch</dt><dd><span className={current.replaced ? 'badge' : 'badge ' + current.status}>{paymentStatusLabel(current)}</span></dd></div>
        <div><dt>Mã đặt chỗ</dt><dd><Link className="text-button" to={bookingPath}>{booking?.booking_code || current.booking_id}</Link></dd></div>
        <div><dt>Đặt chỗ</dt><dd>{bookingStatuses[booking?.status] || 'Đang cập nhật'}</dd></div>
        {manage && current.bank_transaction_id && <div><dt>Mã trên sao kê</dt><dd>{current.bank_transaction_id}</dd></div>}
        {current.paid_at && <div><dt>Thời điểm ghi nhận</dt><dd>{dateTime(current.paid_at, true)}</dd></div>}
      </dl>

      {current.status === 'success' && booking?.status === 'confirmed' &&
        <div className="notice success">Đã ghi nhận thanh toán và xác nhận đặt chỗ.</div>}
      {current.status === 'success' && ['cancelled', 'expired'].includes(booking?.status) &&
        <div className="notice info">Đã ghi nhận thanh toán cho đơn không còn giữ chỗ. Vui lòng theo dõi yêu cầu hoàn tiền.</div>}
      {current.replaced && <div className="notice info">
        Phương thức thanh toán đã được đổi.
        {!manage && booking?.status === 'pending' && holdOpen && current.mode === 'mock' &&
          <> <Link className="text-button" to={bookingPath + '/checkout'}>Mở giao dịch đang chờ</Link></>}
      </div>}
      {current.status === 'failed' && !current.replaced && <div className="notice error">
        Giao dịch không thành công.
        {!manage && booking?.status === 'pending' && holdOpen && ['mock', 'vnpay-sandbox'].includes(current.mode) &&
          <> <Link className="text-button" to={bookingPath + '/checkout'}>Về trang thanh toán để thử lại</Link></>}
      </div>}
      {vnpaySandbox && current.status === 'processing' && <div className="notice info">
        Đang chờ xác nhận từ VNPAY. Dùng nút Làm mới để kiểm tra trạng thái trước khi thử lại.
        {!manage && booking?.status === 'pending' && holdOpen && current.mode === 'vnpay-sandbox' &&
          <> <Link className="text-button" to={bookingPath + '/checkout'}>Về trang thanh toán</Link></>}
      </div>}
      {pending && current.mode !== 'mock' && <p className="notice info">Thanh toán trực tuyến hiện chưa khả dụng.</p>}
      {pending && !holdOpen && <p className="notice info">Thời gian giữ chỗ đã kết thúc. <Link className="text-button" to={bookingPath}>Kiểm tra đặt chỗ</Link></p>}
      {!manage && manualQr && current.transfer && holdOpen && booking?.status === 'pending' &&
        <TransferInstructions transfer={current.transfer} amount={current.amount} reload={reload} />}
      {!manage && manualQr && current.status === 'processing' && (!current.transfer || !holdOpen) && <p className="notice info">Đơn đã dừng nhận chuyển khoản. Nếu đã chuyển, liên hệ công ty với mã giao dịch ngân hàng để được đối chiếu.</p>}

      {canMockPay && !method && <Link className="button" to={bookingPath + '/checkout'}>Chọn phương thức thanh toán</Link>}
      {canMockPay && method && <section className="payment-confirm">
        <h3>Xác nhận thanh toán thử nghiệm</h3>
        {method.id === 'qr' && <figure className="payment-qr">
          <img src="/images/checkout/qr-kiem-thu.png" width="176" height="176" alt="Mã QR chứa thông báo kiểm thử thanh toán" />
          <figcaption>Mã kiểm thử · Không chuyển tiền</figcaption>
        </figure>}
        <p>Chọn kết quả để kiểm tra trạng thái đặt chỗ sau thanh toán.</p>
        <div className="button-row">
          <button className="button" onClick={() => simulate('success')} disabled={state.saving}>Mô phỏng thành công</button>
          <button className="button secondary" onClick={() => simulate('failed')} disabled={state.saving}>Mô phỏng thất bại</button>
          {!state.saving && <Link className="text-button" to={bookingPath + '/checkout?change=1'}>Đổi phương thức</Link>}
        </div>
      </section>}

      {canRefund && !refunding && <button className="button secondary" disabled={state.saving} onClick={() => setRefunding(true)}>Xử lý hoàn tiền</button>}
      {canReconcile && !reconciling && <button className="button" type="button" onClick={() => setReconciling(true)}>Đối chiếu chuyển khoản</button>}
      {canReconcile && reconciling && <form className="editor-form" onSubmit={reconcile}>
        <h3>Ghi nhận khoản chuyển QR</h3>
        <p>Đối chiếu tài khoản nhận, số tiền và nội dung <strong>{current.payment_reference}</strong> trên sao kê trước khi ghi nhận.</p>
        <FormField label="Mã giao dịch ngân hàng" name="bank_transaction_id" maxLength={150} required />
        <FormField label="Số tiền thực nhận (VND)" name="amount" inputMode="numeric" pattern="[0-9]+" maxLength={10} required />
        <label className="checkbox"><input name="verified" type="checkbox" required /><span>Tôi đã kiểm tra khoản tiền thực nhận trên sao kê.</span></label>
        <div className="button-row">
          <button className="button" disabled={state.saving}>Xác nhận đã nhận tiền</button>
          <button className="text-button" type="button" onClick={() => setReconciling(false)}>Đóng</button>
        </div>
      </form>}
      {refunding && canRefund && <form className="editor-form" onSubmit={refund}>
        <h3>Xác nhận hoàn tiền kiểm thử</h3>
        <FormField label="Ghi chú hoàn tiền" name="reason" as="textarea" rows={3} maxLength={500} required />
        <label className="checkbox"><input type="checkbox" required /><span>Tôi xác nhận ghi nhận kết quả mô phỏng.</span></label>
        <div className="button-row">
          <button className="button" disabled={state.saving}>Xác nhận hoàn tiền</button>
          <button className="text-button" type="button" onClick={() => setRefunding(false)}>Đóng</button>
        </div>
      </form>}
    </section>

    {current.refunds?.length > 0 && <section className="panel">
      <h2>Trạng thái hoàn tiền</h2>
      {current.refunds.map(refund => <div className="notice info" key={refund.id}>
        <strong>{money(refund.amount)} · {refundStatuses[refund.status] || refund.status}</strong>
        {refund.reason && <p>{friendlyRefundReason(refund.reason)}</p>}
      </div>)}
    </section>}
  </>;
}

/** Hiển thị thông tin cần đối chiếu lại trên ứng dụng ngân hàng trước khi chuyển. */
function TransferInstructions({ transfer, amount, reload }) {
  const [copyStatus, setCopyStatus] = useState('');
  async function copy(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus('Đã sao chép ' + label + '.');
    } catch {
      setCopyStatus('Hãy chọn và sao chép ' + label + ' từ trang này.');
    }
  }
  return <section className="payment-confirm" aria-label="Thông tin chuyển khoản">
    <h3>Quét QR bằng ứng dụng ngân hàng</h3>
    <figure className="payment-qr"><img src={transfer.image_url} width="220" height="220" alt="QR nhận chuyển khoản của đơn vị vận hành" /></figure>
    <dl className="profile-details">
      <div><dt>Ngân hàng</dt><dd>{transfer.bank_name}</dd></div>
      <div><dt>Chủ tài khoản</dt><dd>{transfer.account_name}</dd></div>
      <div><dt>Số tài khoản</dt><dd>{transfer.account_number} <button className="text-button" type="button" onClick={() => copy(transfer.account_number, 'số tài khoản')}>Sao chép</button></dd></div>
      <div><dt>Số tiền</dt><dd>{money(amount)} <button className="text-button" type="button" onClick={() => copy(String(amount).split('.')[0], 'số tiền')}>Sao chép</button></dd></div>
      <div><dt>Nội dung chuyển khoản</dt><dd>{transfer.memo} <button className="text-button" type="button" onClick={() => copy(transfer.memo, 'nội dung chuyển khoản')}>Sao chép</button></dd></div>
    </dl>
    <p>Kiểm tra người nhận, nhập đúng số tiền và nội dung. Nếu đã chuyển, chờ công ty đối chiếu rồi mới làm mới trạng thái. Mỗi đơn chỉ chuyển một lần.</p>
    {copyStatus && <p role="status">{copyStatus}</p>}
    <button className="button secondary" type="button" onClick={reload}>Kiểm tra trạng thái</button>
  </section>;
}
