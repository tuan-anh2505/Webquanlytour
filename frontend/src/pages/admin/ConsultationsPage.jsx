import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, Feedback, Pagination, RequestState } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { api } from '../../services/api';
import { consultationStatuses, consultationTopics } from '../../services/consultation';
import { dateTime } from '../../services/format';
import '../../components/Consultation.css';

/** Nhân viên đọc yêu cầu theo quyền. Đổi trạng thái cần quyền xử lý riêng. */
export function ConsultationsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const resource = useResource('/manage/consultations?' + params);
  const [state, setState] = useState({});

  function filter(event) {
    event.preventDefault();
    setParams(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value)));
  }

  async function resolve(request) {
    const status = request.status === 'handled' ? 'pending' : 'handled';
    setState({ savingId: request.id });
    try {
      await api.patch(`/manage/consultations/${request.id}`, { status });
      resource.reload();
      setState({ success: status === 'handled' ? 'Đã đánh dấu yêu cầu là đã xử lý.' : 'Đã chuyển yêu cầu về chờ xử lý.' });
    } catch (error) {
      setState({ error: error.message });
    }
  }

  return <>
    <h1>Yêu cầu tư vấn</h1>
    <form className="toolbar consultation-toolbar" onSubmit={filter} key={`${params.get('topic')}-${params.get('status')}`}>
      <FormField label="Chủ đề" name="topic" as="select" defaultValue={params.get('topic') || ''}>
        <option value="">Tất cả chủ đề</option>
        {Object.entries(consultationTopics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </FormField>
      <FormField label="Trạng thái" name="status" as="select" defaultValue={params.get('status') || ''}>
        <option value="">Tất cả trạng thái</option>
        {Object.entries(consultationStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </FormField>
      <button className="button secondary" type="submit">Áp dụng</button>
    </form>
    <Feedback {...state} />
    <RequestState resource={resource}>
      {resource.data?.length ? <div className="consultation-inbox">
        {resource.data.map(request => <article className="panel" key={request.id}>
          <div className="page-heading">
            <div><h2>{request.full_name}</h2><p className="muted">{consultationTopics[request.topic]} · {dateTime(request.created_at, true)}</p></div>
            <span className={`badge ${request.status === 'handled' ? 'active' : 'pending'}`}>{consultationStatuses[request.status]}</span>
          </div>
          <dl className="profile-details">
            {request.phone && <div><dt>Điện thoại</dt><dd><a href={'tel:' + request.phone.replace(/[^+\d]/g, '')}>{request.phone}</a></dd></div>}
            {request.email && <div><dt>Email</dt><dd><a href={'mailto:' + encodeURIComponent(request.email).replace('%40', '@')}>{request.email}</a></dd></div>}
            {request.tour_title && <div><dt>Tour</dt><dd><Link to={`/tours/${encodeURIComponent(request.tour_id)}`}>{request.tour_title}</Link></dd></div>}
            {request.destination && <div><dt>Điểm đến</dt><dd>{request.destination}</dd></div>}
            {request.travel_date && <div><dt>Ngày đi dự kiến</dt><dd>{dateTime(request.travel_date + 'T00:00:00')}</dd></div>}
            {request.group_size && <div><dt>Số khách</dt><dd>{request.group_size}</dd></div>}
          </dl>
          <p className="prose consultation-message">{request.message}</p>
          {can('consultations.write') && <button className="button secondary small" type="button" disabled={Boolean(state.savingId)} onClick={() => resolve(request)}>
            {state.savingId === request.id ? 'Đang lưu…' : request.status === 'handled' ? 'Mở lại yêu cầu' : 'Đánh dấu đã xử lý'}
          </button>}
        </article>)}
      </div> : <EmptyState title="Chưa có yêu cầu phù hợp">Yêu cầu mới từ website sẽ xuất hiện trong hộp thư này.</EmptyState>}
      <Pagination meta={resource.meta} onChange={page => { const next = new URLSearchParams(params); next.set('page', page); setParams(next); }} />
    </RequestState>
  </>;
}
