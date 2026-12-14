import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { RequestState, Feedback } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { dateTime, money } from '../../services/format';
import { bookingPayload, initialPassengerTypes, passengerLabels, quoteBooking } from '../../services/booking';

/** Thu thập hành khách/liên hệ. Backend chốt giá và giữ chỗ trong transaction. */
export function BookingStartPage() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const tourId = params.get('tour');
  const resource = useResource(tourId && /^\d+$/.test(tourId) ? '/tours/' + tourId : null);
  const tour = resource.data;
  const schedule = tour?.schedules?.find(item => String(item.id) === params.get('schedule'));
  const idempotencyKey = useRef(null);
  if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
  const [passengers, setPassengers] = useState(() => initialPassengerTypes(params).map((type, index) => ({
    key: crypto.randomUUID(), full_name: index === 0 ? user.full_name || '' : '', passenger_type: type
  })));
  const [state, setState] = useState({});
  const [promotionCode, setPromotionCode] = useState('');
  const [promotion, setPromotion] = useState({});
  const quote = useMemo(() => {
    try { return schedule ? quoteBooking(passengers, schedule) : null; }
    catch { return null; }
  }, [passengers, schedule]);
  const unavailable = !schedule || !quote || quote.seats > Number(schedule.available_seats) || Number(schedule.available_seats) <= 0;
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const requestQuote = {
    schedule_id: String(schedule?.id || ''),
    passenger_types: passengers.map(passenger => passenger.passenger_type),
    promotion_code: promotionCode.trim().toUpperCase()
  };
  const quoteKey = JSON.stringify(requestQuote);
  const activePromotion = promotion.key === quoteKey ? promotion.data : null;

  /** Cập nhật hành khách mà không gửi giá hoặc quyền chiếm chỗ do client tự gán. */
  function updatePassenger(key, field, value) {
    setPassengers(current => current.map(row => row.key === key ? { ...row, [field]: value } : row));
  }
  function addPassenger() {
    setPassengers(current => [...current, { key: crypto.randomUUID(), full_name: '', passenger_type: 'adult' }]);
  }
  function removePassenger(key) { setPassengers(current => current.filter(row => row.key !== key)); }

  /** Xem số tiền giảm trước khi tạo đơn. Kết quả chỉ dùng cho đúng lịch và nhóm khách đã kiểm tra. */
  async function applyPromotion() {
    if (!requestQuote.promotion_code || unavailable || promotion.loading) return;
    setPromotion({ key: quoteKey, loading: true });
    try {
      const { data } = await api.post('/bookings/quote', requestQuote);
      setPromotion({ key: quoteKey, data });
    } catch (error) {
      setPromotion({ key: quoteKey, error: error.message || 'Không thể kiểm tra mã giảm giá.' });
    }
  }

  /** Dùng lại Idempotency-Key khi thử lại cùng thông tin để tránh tạo trùng đơn. */
  async function submit(event) {
    event.preventDefault();
    if (state.saving || unavailable || promotion.loading) return;
    if (requestQuote.promotion_code && !activePromotion) {
      setState({ error: 'Hãy áp dụng hoặc xóa mã giảm giá trước khi giữ chỗ.' });
      return;
    }
    try {
      const payload = bookingPayload(Object.fromEntries(new FormData(event.currentTarget)), passengers, schedule.id);
      if (activePromotion) {
        payload.promotion_code = activePromotion.promotion_code;
        payload.quoted_total = activePromotion.total_price;
      }
      setState({ saving: true });
      const result = await api.post('/bookings', payload, { headers: { 'Idempotency-Key': idempotencyKey.current } });
      navigate('/bookings/' + result.data.id, { replace: true });
    } catch (error) {
      setState({ error: error.message || 'Không thể tạo booking. Hãy kiểm tra danh sách đơn trước khi gửi lại.' });
    }
  }

  return <div className="container page-space">
    <span className="eyebrow">ĐẶT HÀNH TRÌNH CỦA BẠN</span>
    <h1>Thông tin đặt tour</h1>
    <RequestState resource={resource}>
      {tour && schedule ? <div className="booking-form-layout">
        <form onSubmit={submit}>
          <Feedback error={state.error} />
          <fieldset disabled={state.saving}>
            <section className="panel">
              <h2>Thông tin liên hệ</h2>
              <div className="form-grid">
                <FormField label="Họ và tên liên hệ" name="contact_name" defaultValue={user.full_name || ''} autoComplete="name" maxLength={150} required />
                <FormField label="Email" name="contact_email" type="email" defaultValue={user.email || ''} autoComplete="email" maxLength={255} required />
                <FormField label="Số điện thoại" name="contact_phone" type="tel" defaultValue={user.phone || ''} autoComplete="tel" maxLength={25} required />
              </div>
              <FormField label="Ghi chú cho công ty" name="customer_note" as="textarea" rows={3} maxLength={2000} />
            </section>
            <section className="panel">
              <div className="page-heading">
                <h2>Hành khách ({passengers.length}/30)</h2>
                <button className="button small secondary" type="button" disabled={passengers.length >= 30} onClick={addPassenger}>Thêm hành khách</button>
              </div>
              <p className="muted">Cần ít nhất một người lớn. Người lớn và trẻ em mỗi người sử dụng một chỗ. Em bé không chiếm chỗ riêng.</p>
              {passengers.map((passenger, index) => <article className="passenger-editor" key={passenger.key}>
                <div className="passenger-heading">
                  <h3>Hành khách {index + 1}</h3>
                  {passengers.length > 1 && <button type="button" className="text-button" onClick={() => removePassenger(passenger.key)} aria-label={'Bỏ hành khách ' + (index + 1)}>Bỏ hành khách</button>}
                </div>
                <div className="form-grid">
                  <FormField label="Họ và tên" name={'passenger-name-' + index} value={passenger.full_name} onChange={event => updatePassenger(passenger.key, 'full_name', event.target.value)} maxLength={150} required />
                  <FormField label="Loại hành khách" name={'passenger-type-' + index} as="select" value={passenger.passenger_type} onChange={event => updatePassenger(passenger.key, 'passenger_type', event.target.value)}>
                    {Object.entries(passengerLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </FormField>
                  <FormField label="Ngày sinh (tùy chọn)" name={'passenger-dob-' + index} type="date" max={today} value={passenger.date_of_birth || ''} onChange={event => updatePassenger(passenger.key, 'date_of_birth', event.target.value)} />
                  <FormField label="Giới tính (tùy chọn)" name={'passenger-gender-' + index} as="select" value={passenger.gender || ''} onChange={event => updatePassenger(passenger.key, 'gender', event.target.value)}>
                    <option value="">Chưa cung cấp</option>
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                    <option value="other">Khác</option>
                  </FormField>
                  <FormField label="Loại giấy tờ (tùy chọn)" name={'passenger-document-type-' + index} as="select" value={passenger.document_type || ''} onChange={event => updatePassenger(passenger.key, 'document_type', event.target.value)}>
                    <option value="">Chưa cung cấp</option>
                    <option value="id_card">CCCD/CMND</option>
                    <option value="passport">Hộ chiếu</option>
                  </FormField>
                  <FormField label="Số giấy tờ (tùy chọn)" name={'passenger-document-' + index} value={passenger.document_number || ''} onChange={event => updatePassenger(passenger.key, 'document_number', event.target.value)} maxLength={100} />
                </div>
              </article>)}
            </section>
            <section className="panel">
              <h2>Ưu đãi</h2>
              <FormField label="Mã giảm giá (tùy chọn)" name="promotion_code" value={promotionCode}
                maxLength={50} autoComplete="off" spellCheck={false} disabled={promotion.loading}
                onChange={event => { setPromotionCode(event.target.value); setPromotion({}); setState({}); }}
                onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void applyPromotion(); } }} />
              <div className="button-row">
                <button type="button" className="button small secondary" disabled={!requestQuote.promotion_code || promotion.loading || unavailable} onClick={applyPromotion}>
                  {promotion.loading ? 'Đang kiểm tra…' : 'Áp dụng mã'}
                </button>
                {promotionCode && <button type="button" className="text-button" disabled={promotion.loading} onClick={() => {
                  setPromotionCode(''); setPromotion({}); setState({});
                }}>Bỏ mã</button>}
              </div>
              <Feedback error={promotion.key === quoteKey ? promotion.error : ''} success={activePromotion ? 'Đã tính ưu đãi cho nhóm khách hiện tại.' : ''} />
            </section>
            <section className="panel">
              <label className="checkbox booking-consent"><input type="checkbox" name="accept" required />
                <span>Tôi đã kiểm tra thông tin hành khách và đồng ý với chính sách của tour cùng các điều khoản đặt dịch vụ.</span>
              </label>
              <p className="muted booking-small"><Link to="/chinh-sach/dieu-khoan" target="_blank" rel="noreferrer">Điều khoản đặt dịch vụ</Link> · <Link to="/chinh-sach/bao-mat" target="_blank" rel="noreferrer">Chính sách bảo mật</Link></p>
              {unavailable && <div className="notice error">Số chỗ hiện tại không đủ hoặc lịch đã hết chỗ. Vui lòng chọn lịch khác hoặc giảm số hành khách sử dụng chỗ.</div>}
              <button className="button" disabled={state.saving || unavailable || promotion.loading}>{state.saving ? 'Đang kiểm tra và giữ chỗ…' : 'Xác nhận giữ chỗ'}</button>
              <p className="muted booking-small">Nếu mạng gián đoạn, giữ trang này để gửi lại an toàn hoặc kiểm tra <Link to="/bookings">Booking của tôi</Link>.</p>
            </section>
          </fieldset>
        </form>
        <aside className="booking-order-summary panel">
          <span className="eyebrow">HÀNH TRÌNH ĐÃ CHỌN</span>
          <h2>{tour.title}</h2>
          <dl className="profile-details">
            <div><dt>Khởi hành</dt><dd>{dateTime(schedule.departure_date, true)}</dd></div>
            <div><dt>Chỗ hiện còn</dt><dd>{schedule.available_seats}</dd></div>
            <div><dt>Số chỗ dự kiến dùng</dt><dd>{quote?.seats ?? '—'}</dd></div>
          </dl>
          <dl className="price-breakdown">
            <div><dt>Người lớn</dt><dd>{money(schedule.adult_price)}</dd></div>
            <div><dt>Trẻ em</dt><dd>{money(schedule.child_price)}</dd></div>
            <div><dt>Em bé</dt><dd>{money(schedule.infant_price)}</dd></div>
          </dl>
          {activePromotion && <dl className="profile-details">
            <div><dt>Tạm tính</dt><dd>{money(activePromotion.subtotal)}</dd></div>
            <div><dt>Giảm giá ({activePromotion.promotion_code})</dt><dd>−{money(activePromotion.discount_amount)}</dd></div>
          </dl>}
          <div className="booking-estimate">
            <span>{activePromotion ? 'Dự kiến sau ưu đãi' : 'Tạm tính'}</span>
            <strong>{money(activePromotion?.total_price ?? quote?.total)}</strong>
          </div>
          <p className="booking-small muted">Hệ thống kiểm tra lại giá, số chỗ và ưu đãi khi tạo đơn.</p>
          {tour.cancellation_policy && <details className="booking-policy">
            <summary>Chính sách hủy tour</summary><p className="prose">{tour.cancellation_policy}</p>
          </details>}
          <Link className="text-button" to={'/tours/' + encodeURIComponent(tour.slug || tour.id)}>Chọn lại lịch khởi hành</Link>
        </aside>
      </div> : <div className="panel">
        <h2>Lựa chọn không còn khả dụng</h2>
        <p>Lịch khởi hành có thể đã thay đổi. Mời bạn chọn lại tour.</p>
        <Link className="button" to="/">Khám phá tour</Link>
      </div>}
    </RequestState>
  </div>;
}
