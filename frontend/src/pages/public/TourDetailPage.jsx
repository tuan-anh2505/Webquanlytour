import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { useAuth } from '../../hooks/useAuth';
import { EmptyState, RequestState } from '../../components/Feedback';
import { bookingPath } from '../../services/navigation';
import { dateTime, money } from '../../services/format';
import { TourCommunity } from '../../components/TourCommunity';
import { usePageMeta } from '../../hooks/usePageMeta';
import { DestinationFilms } from '../../components/DestinationFilms';

/** Chi tiết tour và lịch công khai; yêu cầu đăng nhập chỉ khi bấm bắt đầu đặt. */
export function TourDetailPage() {
  const { slug } = useParams();
  const resource = useResource('/tours/' + encodeURIComponent(slug));
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState('');
  const tour = resource.data;
  usePageMeta({ title: tour ? (tour.meta_title || tour.title) + ' | Hành Trình' : resource.error ? 'Không tìm thấy tour' : 'Đang tải hành trình', description: tour?.meta_description || tour?.summary || '', path: '/tours/' + encodeURIComponent(tour?.slug || slug), image: tour?.images?.[0]?.image_url, index: !resource.error, data: tour ? { '@context': 'https://schema.org', '@type': 'TouristTrip', name: tour.title, description: tour.summary || '' } : null });
  const schedules = tour?.schedules || [];
  useEffect(() => { setSelected(''); }, [slug]);
  const selection = schedules.find(schedule => String(schedule.id) === selected);
  // Giữ lịch đã chọn; khách chưa đăng nhập được chuyển qua màn hình xác thực.
  function startBooking() {
    if (!selection || Number(selection.available_seats) <= 0) return;
    const next = bookingPath(tour.id, selection.id);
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
        </div>
        <aside className="booking-card">
          <h2>Lịch khởi hành</h2>
          <p className="muted">{referenceTour ? 'Giá tham khảo cho người lớn' : selection ? 'Giá người lớn' : 'Giá người lớn từ'}</p>
          <div className="big-price">{money(selection?.adult_price ?? tour.base_price)}</div>
          {referenceTour && <p className="booking-note">Lịch và dịch vụ cần được xác nhận trước khi khởi hành.</p>}
          {schedules.length ? <>
            <label className="field"><span>Ngày khởi hành</span>
              <select value={selected} onChange={event => setSelected(event.target.value)}>
                <option value="">Chọn một lịch khởi hành</option>
                {schedules.map(schedule => <option value={schedule.id} key={schedule.id} disabled={Number(schedule.available_seats) <= 0}>
                  {dateTime(schedule.departure_date)} · {Number(schedule.available_seats) > 0 ? `${schedule.available_seats} chỗ còn lại` : 'Hết chỗ'}
                </option>)}
              </select>
            </label>
            {selection && <dl className="price-breakdown">
              <div><dt>Người lớn</dt><dd>{money(selection.adult_price)}</dd></div>
              <div><dt>Trẻ em</dt><dd>{money(selection.child_price)}</dd></div>
              <div><dt>Em bé</dt><dd>{money(selection.infant_price)}</dd></div>
              {selection.return_date && <div><dt>Ngày về</dt><dd>{dateTime(selection.return_date)}</dd></div>}
            </dl>}
            <button className="button wide" disabled={!selection || Number(selection.available_seats) <= 0} onClick={startBooking}>Đặt tour</button>
            {!user && <p className="booking-note">Bạn sẽ đăng nhập ở bước tiếp theo.</p>}
          </> : <EmptyState title="Chưa có lịch mở">Hãy quay lại để xem lịch mới.</EmptyState>}
        </aside>
      </div>
      <TourCommunity key={tour.id} tour={tour} />
    </>}</RequestState>
  </div>;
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
