import { Link, useSearchParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { EmptyState, Pagination, RequestState } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { money } from '../../services/format';
import { usePageMeta } from '../../hooks/usePageMeta';
import { Destinations, HomeStories } from '../../components/HomeCollections';
import { DestinationFilms } from '../../components/DestinationFilms';

const budgetInput = {
  type: 'text',
  inputMode: 'decimal',
  pattern: '[0-9]{1,10}([.,][0-9]{1,2})?',
  maxLength: 13,
  title: 'Nhập số tiền, ví dụ 3500000'
};

/** Trang khám phá công khai; mọi thay đổi bộ lọc được lưu trong URL. */
export function TourListPage() {
  const [params, setParams] = useSearchParams();
  usePageMeta({ title: 'Khám phá hành trình | Hành Trình', description: 'Tìm tour, xem lịch khởi hành và số chỗ. Tự do khám phá trước khi đăng nhập đặt tour.', path: '/', index: !params.toString() });
  const categories = useResource('/categories');
  const home = useResource('/home');
  const query = new URLSearchParams(params);
  query.set('limit', '9');
  const tours = useResource('/tours?' + query);
  // Ghi bộ lọc vào URL, đồng thời quay về trang đầu của kết quả.
  function search(event) {
    event.preventDefault();
    const next = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      const text = String(value).trim();
      if (text) next.set(key, key === 'min_price' || key === 'max_price' ? text.replace(',', '.') : text);
    }
    setParams(next);
    requestAnimationFrame(() => document.getElementById('tours')?.scrollIntoView());
  }
  // Chuyển trang nhưng giữ nguyên các điều kiện tìm kiếm.
  function goToPage(page) { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next); }
  return <>
    <section className="hero photo-hero">
      {home.data?.destinations?.[0]?.image_url && <img className="hero-photo" src={home.data.destinations[0].image_url} alt="" fetchPriority="high" />}
      <div className="container hero-content">
        <h1>Khám phá Việt Nam<br /><em>theo cách của bạn</em></h1>
        <p>Từ buổi sớm trên vịnh Hạ Long đến đêm đèn lồng Hội An.</p>
        <form className="hero-search" onSubmit={search} key={'hero-' + params.toString()}>
          <FormField label="Điểm đến" name="destination" placeholder="Hạ Long, Đà Lạt…" defaultValue={params.get('destination') || ''} maxLength={255} />
          <FormField label="Danh mục" name="category_id" as="select" defaultValue={params.get('category_id') || ''}>
            <option value="">Tất cả danh mục</option>
            {(categories.data || []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </FormField>
          <FormField label="Ngân sách tối đa (VND)" name="max_price" {...budgetInput} placeholder="Không giới hạn" defaultValue={params.get('max_price') || ''} />
          <button className="button coral">Tìm hành trình</button>
        </form>
      </div>
    </section>
    {!params.toString() && <>
      <Destinations data={home.data?.destinations} />
      <DestinationFilms />
    </>}
    <div className="container tour-section" id="tours"><div className="section-heading"><h2>Tour du lịch</h2></div>
      <details className="advanced-search"><summary>Bộ lọc chi tiết · thời gian, mức giá và loại tour</summary><form className="search-panel" onSubmit={search} key={params.toString()}>
        <FormField label="Tìm hành trình" name="q" placeholder="Tên tour, từ khóa…" defaultValue={params.get('q') || ''} maxLength={200} />
        <FormField label="Điểm đến" name="destination" placeholder="Bạn muốn đi đâu?" defaultValue={params.get('destination') || ''} maxLength={255} />
        <FormField label="Danh mục" name="category_id" as="select" defaultValue={params.get('category_id') || ''}><option value="">Tất cả danh mục</option>{(categories.data || []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</FormField>
        <FormField label="Loại tour" name="tour_type" as="select" defaultValue={params.get('tour_type') || ''}><option value="">Tất cả loại tour</option><option value="domestic">Trong nước</option><option value="international">Quốc tế</option></FormField>
        <FormField label="Giá từ (VND)" name="min_price" {...budgetInput} defaultValue={params.get('min_price') || ''} placeholder="Không giới hạn" />
        <FormField label="Giá đến (VND)" name="max_price" {...budgetInput} defaultValue={params.get('max_price') || ''} placeholder="Không giới hạn" />
        <FormField label="Khởi hành từ" name="departure_from" type="date" defaultValue={params.get('departure_from') || ''} />
        <FormField label="Khởi hành đến" name="departure_to" type="date" defaultValue={params.get('departure_to') || ''} />
        <div className="filter-actions"><button className="button" type="submit">Tìm tour <span aria-hidden="true">→</span></button><button className="text-button" type="button" onClick={() => setParams({})}>Xóa bộ lọc</button></div>
      </form></details>
      <RequestState resource={tours}><div className="results-heading"><p><strong>{tours.meta?.total || 0}</strong> hành trình phù hợp</p><span className="muted">Lịch khởi hành & giá được cập nhật từ hệ thống</span></div>{tours.data?.length ? <div className="tour-grid">{tours.data.map(tour => <TourCard key={tour.id} tour={tour} />)}</div> : <EmptyState title="Chưa tìm thấy hành trình phù hợp">Hãy thử điểm đến khác hoặc điều chỉnh bộ lọc. Các tour đang mở sẽ xuất hiện tại đây.</EmptyState>}<Pagination meta={tours.meta} onChange={goToPage} /></RequestState>
    </div>
    {!params.toString() && <HomeStories data={home.data} />}
  </>;
}

/** Thẻ tour lấy trực tiếp từ API, dùng khung minh họa khi chưa có ảnh. */
function TourCard({ tour }) {
  const url = `/tours/${encodeURIComponent(tour.slug || tour.id)}`;
  return <article className="tour-card">
    <Link className="tour-photo" to={url} tabIndex={-1} aria-hidden="true">
      {tour.featured_image_url ? <img src={tour.featured_image_url} alt="" loading="lazy" /> : <div className="photo-placeholder"><span>✦</span></div>}
      <span className="photo-tag">{tour.tour_type === 'international' ? 'Quốc tế' : 'Trong nước'}</span>
    </Link>
    <div className="tour-card-body">
      <p className="tour-location">{tour.destination || tour.category_name || 'Khám phá điểm đến'}</p>
      <h3><Link to={url}>{tour.title}</Link></h3>
      <p className="tour-duration">{tour.duration_days} ngày · {tour.duration_nights} đêm{tour.departure_location ? ` · Từ ${tour.departure_location}` : ''}</p>
      <div className="tour-card-bottom">
        <div><small>{tour.slug?.startsWith('demo-vn-') ? 'Giá tham khảo từ' : 'Giá người lớn từ'}</small><strong>{money(tour.base_price)}</strong></div>
        <Link className="text-button" to={url} aria-label={`Xem tour ${tour.title}`}>Xem tour</Link>
      </div>
    </div>
  </article>;
}
