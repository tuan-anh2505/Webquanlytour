import { useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { EmptyState, Pagination, RequestState } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { dateTime, money } from '../../services/format';
import { usePageMeta } from '../../hooks/usePageMeta';
import { Destinations, HomeOffer, HomeStories } from '../../components/HomeCollections';
import { DestinationFilms } from '../../components/DestinationFilms';
import './TourListPage.css';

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
  const { hash } = useLocation();
  const browsingAll = [...params.keys()].every(key => key === 'page' || key === 'sort');
  const categories = useResource('/categories');
  const home = useResource(browsingAll ? '/home' : null);
  const categoryList = categories.data || [];
  const comboCategory = categoryList.find(item => item.slug === 'combo');
  const category = categoryList.find(item => String(item.id) === params.get('category_id') || item.slug === params.get('category_slug'));
  const tourType = params.get('tour_type');
  const destination = params.get('destination');
  const heading = destination ? `Tour ${destination}` : category?.name || (tourType === 'domestic' ? 'Tour trong nước' : tourType === 'international' ? 'Tour quốc tế' : 'Tour du lịch');
  const selectedCategory = category?.id ?? params.get('category_id') ?? '';
  const sort = params.get('sort') || 'departure_asc';
  usePageMeta({ title: `${browsingAll ? 'Khám phá hành trình' : heading} | Hành Trình`, description: 'Tìm tour, xem lịch khởi hành và số chỗ. Tự do khám phá trước khi đăng nhập đặt tour.', path: '/', index: !params.size });
  const query = new URLSearchParams(params);
  query.set('limit', '9');
  const tours = useResource('/tours?' + query);

  useEffect(() => {
    if (hash === '#tours') document.getElementById('tours')?.scrollIntoView();
  }, [hash, params]);

  // Ghi bộ lọc vào URL, đồng thời quay về trang đầu của kết quả.
  function search(event) {
    event.preventDefault();
    const next = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      const text = String(value).trim();
      if (text) next.set(key, key === 'min_price' || key === 'max_price' ? text.replace(',', '.') : text);
    }
    if (params.has('sort')) next.set('sort', sort);
    setParams(next);
    requestAnimationFrame(() => document.getElementById('tours')?.scrollIntoView());
  }
  function changeSort(event) {
    const next = new URLSearchParams(params);
    const value = event.target.value;
    if (value === 'departure_asc') next.delete('sort');
    else next.set('sort', value);
    next.delete('page');
    setParams(next);
  }
  // Chuyển trang nhưng giữ nguyên các điều kiện tìm kiếm.
  function goToPage(page) { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next); }
  return <>
    {browsingAll && <section className="hero photo-hero">
      {home.data?.destinations?.[0]?.image_url && <img className="hero-photo" src={home.data.destinations[0].image_url} alt="" fetchPriority="high" />}
      <div className="container hero-content">
        <h1>Khám phá Việt Nam<br /><em>theo cách của bạn</em></h1>
        <p>Từ buổi sớm trên vịnh Hạ Long đến đêm đèn lồng Hội An.</p>
        <form className="hero-search" onSubmit={search} key={'hero-' + params.toString()}>
          <FormField label="Điểm đến" name="destination" placeholder="Hạ Long, Đà Lạt…" defaultValue={params.get('destination') || ''} maxLength={255} />
          <FormField label="Danh mục" name="category_id" as="select" defaultValue={selectedCategory}>
            <option value="">Tất cả danh mục</option>
            {categoryList.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </FormField>
          <FormField label="Giá tối đa mỗi người lớn (VND)" name="max_price" {...budgetInput} placeholder="Không giới hạn" defaultValue={params.get('max_price') || ''} />
          <button className="button coral">Tìm hành trình</button>
        </form>
      </div>
    </section>}
    {browsingAll && <>
      <HomeOffer offer={home.data?.offer} />
      <Destinations data={home.data?.destinations} />
      <DestinationFilms />
    </>}
    <section className="container tour-section" id="tours">
      <div className="section-heading">{browsingAll ? <h2>{heading}</h2> : <h1>{heading}</h1>}</div>
      <nav className="catalog-tabs" aria-label="Nhóm tour">
        <Link to="/#tours" aria-current={!tourType && !category ? 'page' : undefined}>Tất cả</Link>
        <Link to="/?tour_type=domestic#tours" aria-current={tourType === 'domestic' && !category ? 'page' : undefined}>Trong nước</Link>
        <Link to="/?tour_type=international#tours" aria-current={tourType === 'international' && !category ? 'page' : undefined}>Quốc tế</Link>
        {comboCategory && <Link to="/?category_slug=combo#tours" aria-current={category?.slug === 'combo' ? 'page' : undefined}>{comboCategory.name}</Link>}
      </nav>
      <details className="advanced-search"><summary>Bộ lọc chi tiết</summary><form className="search-panel" onSubmit={search} key={params.toString() + ':' + selectedCategory}>
        <FormField label="Tìm hành trình" name="q" placeholder="Tên tour, từ khóa…" defaultValue={params.get('q') || ''} maxLength={200} />
        <FormField label="Điểm đến" name="destination" placeholder="Bạn muốn đi đâu?" defaultValue={params.get('destination') || ''} maxLength={255} />
        <FormField label="Nơi khởi hành" name="departure_location" placeholder="Ví dụ Hải Phòng" defaultValue={params.get('departure_location') || ''} maxLength={200} />
        <FormField label="Danh mục" name="category_id" as="select" defaultValue={selectedCategory}><option value="">Tất cả danh mục</option>{categoryList.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</FormField>
        <FormField label="Loại tour" name="tour_type" as="select" defaultValue={params.get('tour_type') || ''}><option value="">Tất cả loại tour</option><option value="domestic">Trong nước</option><option value="international">Quốc tế</option></FormField>
        <FormField label="Số chỗ cần (không tính em bé)" name="seats" inputMode="numeric" pattern="[1-9]|[12][0-9]|30" maxLength={2} defaultValue={params.get('seats') || ''} />
        <FormField label="Giá người lớn từ (VND)" name="min_price" {...budgetInput} defaultValue={params.get('min_price') || ''} placeholder="Không giới hạn" />
        <FormField label="Giá người lớn đến (VND)" name="max_price" {...budgetInput} defaultValue={params.get('max_price') || ''} placeholder="Không giới hạn" />
        <FormField label="Khởi hành từ" name="departure_from" type="date" defaultValue={params.get('departure_from') || ''} />
        <FormField label="Khởi hành đến" name="departure_to" type="date" defaultValue={params.get('departure_to') || ''} />
        <FormField label="Thời lượng từ (ngày)" name="duration_min" inputMode="numeric" pattern="[1-9][0-9]{0,4}" maxLength={5} defaultValue={params.get('duration_min') || ''} />
        <FormField label="Thời lượng đến (ngày)" name="duration_max" inputMode="numeric" pattern="[1-9][0-9]{0,4}" maxLength={5} defaultValue={params.get('duration_max') || ''} />
        <div className="filter-actions"><button className="button" type="submit">Tìm tour</button><button className="text-button" type="button" onClick={() => setParams({})}>Xóa bộ lọc</button></div>
      </form></details>
      <div className="results-heading catalog-results">
        <p aria-live="polite">{tours.meta && <><strong>{tours.meta.total}</strong> hành trình phù hợp</>}</p>
        <FormField label="Sắp xếp" name="sort" as="select" value={sort} onChange={changeSort}>
          <option value="departure_asc">Khởi hành gần nhất</option>
          <option value="price_asc">Giá tăng dần</option>
          <option value="price_desc">Giá giảm dần</option>
          <option value="newest">Tour mới thêm</option>
        </FormField>
      </div>
      <RequestState resource={tours}>
        {tours.data?.length ? <div className="tour-grid">{tours.data.map(tour => <TourCard key={tour.id} tour={tour} />)}</div> : <EmptyState title="Chưa tìm thấy hành trình phù hợp">Hãy thử điểm đến khác hoặc điều chỉnh bộ lọc.</EmptyState>}
        <Pagination meta={tours.meta} onChange={goToPage} />
      </RequestState>
    </section>
    {browsingAll && <HomeStories data={home.data} />}
  </>;
}

/** Thẻ tour lấy trực tiếp từ API, dùng khung minh họa khi chưa có ảnh. */
function TourCard({ tour }) {
  const departure = tour.next_schedule_id;
  const baseUrl = `/tours/${encodeURIComponent(tour.slug || tour.id)}`;
  const url = departure ? `${baseUrl}?schedule=${encodeURIComponent(departure)}` : baseUrl;
  return <article className="tour-card">
    <Link className="tour-photo" to={url} tabIndex={-1} aria-hidden="true">
      {tour.featured_image_url ? <img src={tour.featured_image_url} alt="" loading="lazy" /> : <div className="photo-placeholder"><span>✦</span></div>}
      <span className="photo-tag">{tour.tour_type === 'international' ? 'Quốc tế' : 'Trong nước'}</span>
    </Link>
    <div className="tour-card-body">
      <p className="tour-location">{tour.destination || tour.category_name || 'Khám phá điểm đến'}</p>
      <h3><Link to={url}>{tour.title}</Link></h3>
      <p className="tour-duration">{tour.duration_days} ngày{Number(tour.duration_nights) > 0 && ` · ${tour.duration_nights} đêm`}{tour.departure_location ? ` · Từ ${tour.departure_location}` : ''}</p>
      <p className="catalog-departure">{departure ? <><time dateTime={String(tour.next_departure_date).replace(' ', 'T')}>{dateTime(tour.next_departure_date)}</time><span>Còn {tour.next_available_seats} chỗ</span></> : 'Chưa có lịch còn chỗ'}</p>
      <div className="tour-card-bottom">
        <div><small>{!departure || tour.slug?.startsWith('demo-vn-') ? 'Giá tham khảo' : 'Giá người lớn'}</small><strong>{money(tour.next_adult_price ?? tour.base_price)}</strong></div>
        <Link className="text-button" to={url} aria-label={`Xem tour ${tour.title}`}>Xem tour</Link>
      </div>
    </div>
  </article>;
}
