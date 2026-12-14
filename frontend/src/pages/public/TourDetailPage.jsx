import { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { useAuth } from '../../hooks/useAuth';
import { EmptyState, RequestState } from '../../components/Feedback';
import { bookingPath } from '../../services/navigation';
import { quoteBooking } from '../../services/booking';
import { dateTime, money } from '../../services/format';
import { FormField } from '../../components/FormField';
import { TourCommunity } from '../../components/TourCommunity';
import { usePageMeta } from '../../hooks/usePageMeta';
import { DestinationFilms } from '../../components/DestinationFilms';
import { CompanyContactLinks } from './CompanyInfoPage';

/** Chi tiết tour và lịch công khai; yêu cầu đăng nhập chỉ khi bấm bắt đầu đặt. */
export function TourDetailPage() {
  const { slug } = useParams();
  const resource = useResource('/tours/' + encodeURIComponent(slug));
  const { user } = useAuth();
  const { company } = useOutletContext();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tour = resource.data;
  usePageMeta({ title: tour ? (tour.meta_title || tour.title) + ' | Hành Trình' : resource.error ? 'Không tìm thấy tour' : 'Đang tải hành trình', description: tour?.meta_description || tour?.summary || '', path: '/tours/' + encodeURIComponent(tour?.slug || slug), image: tour?.images?.[0]?.image_url, index: !resource.error, data: tour ? { '@context': 'https://schema.org', '@type': 'TouristTrip', name: tour.title, description: tour.summary || '' } : null });
  const schedules = tour?.schedules || [];
  const selection = schedules.find(schedule => String(schedule.id) === params.get('schedule') && Number(schedule.available_seats) > 0);
  const lowestAvailablePrice = schedules.reduce((lowest, schedule) => {
    if (Number(schedule.available_seats) <= 0) return lowest;
    return lowest == null || Number(schedule.adult_price) < Number(lowest) ? schedule.adult_price : lowest;
  }, null);
  function selectSchedule(id) {
    const next = new URLSearchParams(params);
    if (id) next.set('schedule', id); else next.delete('schedule');
    setParams(next, { replace: true, preventScrollReset: true });
  }
  // Giữ lịch đã chọn; khách chưa đăng nhập được chuyển qua màn hình xác thực.
  function startBooking(passengerCounts) {
    if (!selection || Number(selection.available_seats) <= 0) return;
    const next = bookingPath(tour.id, selection.id, passengerCounts);
    navigate(user ? next : '/login?next=' + encodeURIComponent(next));
  }
  const referenceTour = tour?.slug?.startsWith('demo-vn-');

  return <div className="container page-space">
    <RequestState resource={resource}>{tour && <>
      <nav className="breadcrumb" aria-label="Đường dẫn"><Link to="/">Tour du lịch</Link><span>/</span><span>{tour.title}</span></nav>
      <div className="detail-heading"><div>
        <h1>{tour.title}</h1>
        <p className="muted">
          {tour.destination || 'Điểm đến đang cập nhật'} · {tour.duration_days} ngày {tour.duration_nights} đêm
          {tour.departure_location && <> · Khởi hành từ {tour.departure_location}</>}
          {' · Mã tour HT-' + tour.id}
        </p>
      </div></div>
      {tour.images?.length > 0 && <div className="detail-gallery">
        {tour.images.slice(0, 3).map((image, index) => <img key={image.id} src={image.image_url} alt={image.alt_text || tour.title} loading={index === 0 ? 'eager' : 'lazy'} />)}
      </div>}
      <div className="detail-layout">
        <div className="detail-content">
          {tour.summary && <p className="lead">{tour.summary}</p>}
          {tour.description && <section className="content-section">
            <h2>Giới thiệu hành trình</h2><p className="prose">{tour.description}</p>
          </section>}
          <DestinationFilms destination={tour.destination ?? ''} />
          <TourFacts title="Điểm nổi bật" text={tour.highlights} />
          <section className="content-section">
            <h2>Lịch trình</h2>
            {tour.itineraries?.length ? <div className="itinerary">{tour.itineraries.map(day => <article key={day.id}>
              <span className="day-number" aria-hidden="true">{String(day.day_number).padStart(2, '0')}</span>
              <div><h3>Ngày {day.day_number} · {day.title.replace(/^Ngày\s+\d+\s*[·:]\s*/i, '')}</h3><p className="prose">{day.content}</p></div>
            </article>)}</div> : <p className="muted">Lịch trình chi tiết đang được cập nhật.</p>}
          </section>
          <TourFacts title="Dịch vụ bao gồm" text={tour.included_services} />
          <TourFacts title="Dịch vụ không bao gồm" text={tour.excluded_services} />
          {tour.cancellation_policy && <section className="content-section">
            <h2>Chính sách hủy</h2><p className="prose">{tour.cancellation_policy}</p>
          </section>}
          {schedules.length > 0 && <section className="content-section" aria-labelledby="departure-options">
            <h2 id="departure-options">Các lịch khởi hành</h2>
            <div className="table-wrap"><table>
              <thead><tr><th scope="col">Khởi hành</th><th scope="col">Ngày về</th><th scope="col">Giá người lớn</th><th scope="col">Còn chỗ</th><th scope="col">Lựa chọn</th></tr></thead>
              <tbody>{schedules.map(schedule => <tr key={schedule.id}>
                <td>{dateTime(schedule.departure_date, true)}</td>
                <td>{schedule.return_date ? dateTime(schedule.return_date, true) : 'Đang cập nhật'}</td>
                <td>{money(schedule.adult_price)}</td>
                <td>{Number(schedule.available_seats) > 0 ? `${schedule.available_seats} chỗ` : 'Hết chỗ'}</td>
                <td>{Number(schedule.available_seats) > 0 && <button className="button small secondary" type="button" aria-pressed={String(selection?.id) === String(schedule.id)} onClick={() => selectSchedule(schedule.id)}>
                  {String(selection?.id) === String(schedule.id) ? 'Đã chọn' : 'Chọn lịch'}
                </button>}</td>
              </tr>)}</tbody>
            </table></div>
          </section>}
        </div>
        <aside className="booking-card">
          <h2>Lịch khởi hành</h2>
          <p className="muted">{referenceTour || lowestAvailablePrice == null ? 'Giá tham khảo cho người lớn' : selection ? 'Giá người lớn' : 'Giá người lớn từ'}</p>
          <div className="big-price">{money(selection?.adult_price ?? lowestAvailablePrice ?? tour.base_price)}</div>
          {referenceTour && <p className="booking-note">Lịch và dịch vụ cần được xác nhận trước khi khởi hành.</p>}
          {schedules.length ? <>
            <label className="field"><span>Ngày khởi hành</span>
              <select value={selection?.id || ''} onChange={event => selectSchedule(event.target.value)}>
                <option value="">Chọn một lịch khởi hành</option>
                {schedules.map(schedule => <option value={schedule.id} key={schedule.id} disabled={Number(schedule.available_seats) <= 0}>
                  {dateTime(schedule.departure_date, true)} · {Number(schedule.available_seats) > 0 ? `${schedule.available_seats} chỗ còn lại` : 'Hết chỗ'}
                </option>)}
              </select>
            </label>
            {selection && <dl className="price-breakdown">
              <div><dt>Người lớn</dt><dd>{money(selection.adult_price)}</dd></div>
              <div><dt>Trẻ em</dt><dd>{money(selection.child_price)}</dd></div>
              <div><dt>Em bé</dt><dd>{money(selection.infant_price)}</dd></div>
              {selection.return_date && <div><dt>Ngày về</dt><dd>{dateTime(selection.return_date)}</dd></div>}
            </dl>}
            {selection ? <TourPriceSelection key={tour.id} schedule={selection} onBook={startBooking} /> : <button className="button wide" disabled>Đặt tour</button>}
            {!user && <p className="booking-note">Bạn sẽ đăng nhập ở bước tiếp theo.</p>}
          </> : <EmptyState title="Chưa có lịch mở">Hãy quay lại để xem lịch mới.</EmptyState>}
          <div className="tour-sales-actions">
            <Link className="button secondary wide" to={'/lien-he?topic=tour&tour=' + encodeURIComponent(tour.id)}>Tư vấn tour này</Link>
            <CompanyContactLinks company={company} />
          </div>
        </aside>
      </div>
      <TourCommunity key={tour.id} tour={tour} />
    </>}</RequestState>
  </div>;
}

/** Báo giá tạm tính từ lịch công khai, giữ số khách đã chọn khi chuyển sang form đặt chỗ. */
function TourPriceSelection({ schedule, onBook }) {
  const [counts, setCounts] = useState({ adults: '1', children: '0', infants: '0' });
  const options = Object.entries({ adults: ['Người lớn', 'adult'], children: ['Trẻ em', 'child'], infants: ['Em bé', 'infant'] });
  const totalPeople = Object.values(counts).reduce((sum, count) => sum + Number(count), 0);
  const valid = Object.values(counts).every(value => /^\d{1,2}$/.test(value)) && Number(counts.adults) >= 1 && totalPeople <= 30;
  let quote;
  if (valid) {
    const passengers = options.flatMap(([key, [, passenger_type]]) => Array.from({ length: Number(counts[key]) }, () => ({ passenger_type })));
    try { quote = quoteBooking(passengers, schedule); } catch { /* Form đặt chỗ sẽ đọc lại giá từ server. */ }
  }
  const enoughSeats = Number(counts.adults) + Number(counts.children) <= Number(schedule.available_seats);

  function submit(event) {
    event.preventDefault();
    if (valid && enoughSeats) onBook({ adults: Number(counts.adults), children: Number(counts.children), infants: Number(counts.infants) });
  }

  return <form className="tour-party-picker" onSubmit={submit}>
    <div className="tour-party-grid">
      {options.map(([key, [label]]) => <FormField key={key} name={key} label={label} type="number" inputMode="numeric" min={key === 'adults' ? 1 : 0} max={30} step={1} value={counts[key]} onChange={event => setCounts({ ...counts, [key]: event.target.value })} required />)}
    </div>
    <p className="tour-party-total">Tạm tính <strong>{quote ? money(quote.total) : '—'}</strong></p>
    {!valid && <p className="booking-note" role="status">Chọn ít nhất một người lớn và tối đa 30 hành khách.</p>}
    {valid && !enoughSeats && <p className="booking-note" role="status">Lịch này còn {schedule.available_seats} chỗ cho người lớn và trẻ em.</p>}
    <button className="button wide" disabled={!valid || !enoughSeats}>Đặt tour</button>
  </form>;
}

/** Mỗi dòng nội dung dịch vụ được trình bày thành một mục dễ đọc. */
function TourFacts({ title, text }) {
  const facts = text?.split('\n').map(line => line.trim()).filter(Boolean);
  if (!facts?.length) return null;
  return <section className="content-section">
    <h2>{title}</h2>
    <ul className="tour-facts">{facts.map((fact, index) => <li key={index}>{fact}</li>)}</ul>
  </section>;
}
