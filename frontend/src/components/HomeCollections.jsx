import { Link } from 'react-router-dom';

/** Chỉ quảng bá ưu đãi khi có nội dung do người vận hành xuất bản. */
export function HomeOffer({ offer }) {
  if (!offer) return null;
  return <section className="container home-published-offer">
    <div className="panel home-published-offer-inner">
      <div><h2>{offer.title}</h2>{offer.summary && <p>{offer.summary}</p>}</div>
      <Link className="button secondary" to="/uu-dai">Xem ưu đãi</Link>
    </div>
  </section>;
}

/** Thẻ điểm đến dùng nội dung tour đang mở; không hiển thị số liệu quảng cáo giả. */
export function Destinations({ data }) {
  if (!data?.length) return null;
  return <section className="container destination-section">
    <div className="section-heading">
      <h2>Điểm đến trong nước</h2>
      <a className="text-button" href="#tours">Xem tất cả tour</a>
    </div>
    <div className="destination-grid">{data.map(item => <Link key={item.destination} className="destination-card" to={'/?destination=' + encodeURIComponent(item.destination) + '#tours'}>
      {item.image_url && <img src={item.image_url} alt="" loading="lazy" />}
      <div>
        <h3>{item.destination}</h3>
        <small>{item.tour_count} hành trình</small>
      </div>
    </Link>)}</div>
  </section>;
}
/** Chỉ hiện khu vực đánh giá khi có nhận xét công khai. */
export function HomeStories({ data }) {
  return <>
    {data?.articles?.length > 0 && <section className="container home-stories">
      <div className="section-heading">
        <h2>Cẩm nang du lịch</h2>
        <Link className="text-button" to="/articles">Tất cả bài viết</Link>
      </div>
      <div className="story-grid">{data.articles.map(article => <article className="story-card" key={article.id}>
        {article.cover_image_url && <Link to={'/articles/' + article.slug} tabIndex={-1} aria-hidden="true">
          <img src={article.cover_image_url} alt="" loading="lazy" />
        </Link>}
        <div>
          <h3><Link to={'/articles/' + article.slug}>{article.title}</Link></h3>
          <p>{article.summary}</p>
        </div>
      </article>)}</div>
    </section>}
    {data?.reviews?.length > 0 && <section className="home-reviews">
      <div className="container">
        <div className="section-heading"><h2>Chia sẻ sau chuyến đi</h2></div>
        <div className="story-grid">{data.reviews.map(review => <article className="quote-card" key={review.id}>
          <span className="review-stars" aria-label={review.rating + ' trên 5 sao'}>{'★'.repeat(Number(review.rating))}</span>
          {review.comment && <p>{review.comment}</p>}
          <div><strong>{review.customer_name}</strong><Link to={'/tours/' + review.slug}>{review.tour_title}</Link></div>
        </article>)}</div>
      </div>
    </section>}
  </>;
}
