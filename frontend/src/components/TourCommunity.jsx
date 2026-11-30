import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import { api } from '../services/api';
import { Feedback, Pagination, RequestState } from './Feedback';
import { FormField } from './FormField';
import { dateTime } from '../services/format';

/** Đánh giá công khai, đánh giá chính chủ có kiểm duyệt và nút yêu thích theo đúng phiên Customer. */
export function TourCommunity({ tour }) {
  const { user } = useAuth();
  const navigate = useNavigate(), location = useLocation();
  const [page, setPage] = useState(1), [state, setState] = useState({});
  const reviews = useResource(`/tours/${tour.id}/reviews?page=${page}&limit=6`);
  const own = useResource(user ? `/tours/${tour.id}/review` : null);
  const saved = useResource(user ? `/wishlist/${tour.id}` : null);
  /** Chỉ gửi quan hệ tour/khách; thao tác lặp không sinh bản ghi yêu thích trùng. */
  async function toggle() {
    if (!user) { navigate('/login?next=' + encodeURIComponent(location.pathname)); return; }
    setState({ saving: true });
    try { await (saved.data?.saved ? api.delete(`/wishlist/${tour.id}`) : api.put(`/wishlist/${tour.id}`, {})); saved.reload(); setState({}); }
    catch (error) { setState({ error: error.message }); }
  }
  /** Đánh giá được đưa về pending; chỉ server quyết định khách có thực sự hoàn thành tour. */
  async function submit(event) {
    event.preventDefault(); const body = Object.fromEntries(new FormData(event.currentTarget)); body.rating = Number(body.rating);
    setState({ saving: true });
    try { await api.put(`/tours/${tour.id}/review`, body); own.reload(); reviews.reload(); setState({ success: 'Đã gửi đánh giá, đang chờ kiểm duyệt.' }); }
    catch (error) { setState({ error: error.message }); }
  }
  return <section className="content-section community-section">
    <div className="page-heading">
      <h2>Đánh giá hành trình</h2>
      <button className="button secondary small" disabled={state.saving || (user && saved.loading)} onClick={toggle}>
        {saved.data?.saved ? '♥ Đã lưu' : '♡ Lưu tour'}
      </button>
    </div>
    <Feedback {...state} />
    <RequestState resource={reviews}>
      {reviews.summary?.total > 0 && <p className="review-summary">
        <strong>★ {new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(reviews.summary.average)}</strong>
        {' / 5 · '}{reviews.summary.total} đánh giá
      </p>}
      {reviews.data?.length ? reviews.data.map(review => <article className="review-card" key={review.id}>
        <div>
          <strong>{review.customer_name}</strong>
          <span aria-label={review.rating + ' trên 5 sao'}>{'★'.repeat(Number(review.rating))}</span>
        </div>
        {review.comment && <p className="prose">{review.comment}</p>}
        <small className="muted">{dateTime(review.created_at)}</small>
      </article>) : <p className="muted">Hành trình này chưa có đánh giá.</p>}
      <Pagination meta={reviews.meta} onChange={setPage} />
    </RequestState>
    {user && <RequestState resource={own}>
      {own.data?.eligible && <form className="panel review-form" onSubmit={submit} key={own.data.review?.id || 'new'}>
        <h3>{own.data.review ? 'Cập nhật đánh giá của bạn' : 'Chia sẻ trải nghiệm của bạn'}</h3>
        {own.data.review && <p className="notice info">
          {{ pending: 'Đang chờ duyệt.', published: 'Đã đăng. Nội dung sau khi sửa sẽ được duyệt lại.', hidden: 'Đang ẩn. Nội dung sau khi sửa sẽ được duyệt lại.' }[own.data.review.status]}
        </p>}
        <FormField label="Điểm đánh giá" name="rating" as="select" defaultValue={own.data.review?.rating || 5}>
          {[5,4,3,2,1].map(value => <option key={value} value={value}>{value} sao</option>)}
        </FormField>
        <FormField label="Trải nghiệm của bạn" name="comment" as="textarea" rows={4} maxLength={5000} defaultValue={own.data.review?.comment || ''} />
        <button className="button" disabled={state.saving}>Gửi đánh giá</button>
      </form>}
    </RequestState>}
  </section>;
}
