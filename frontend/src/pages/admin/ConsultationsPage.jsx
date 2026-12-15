import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, Feedback, Pagination, RequestState } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { useAuth } from '../../hooks/useAuth';
import { useConsultationThread } from '../../hooks/useConsultationThread';
import { useResource } from '../../hooks/useResource';
import { api } from '../../services/api';
import { buildConsultationThreadPath, CONSULTATION_REPLY_MAX_LENGTH, consultationStatuses, consultationTopics } from '../../services/consultation';
import { dateTime } from '../../services/format';
import '../../components/Consultation.css';
import './ConsultationsPage.css';

/** Nhân viên xem yêu cầu và trao đổi với khách theo quyền được cấp. */
export function ConsultationsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const resource = useResource('/manage/consultations?' + params);
  const [state, setState] = useState({});
  const [openId, setOpenId] = useState(null);
  const canWrite = can('consultations.read') && can('consultations.write');

  function filter(event) {
    event.preventDefault();
    setParams(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value)));
  }

  async function resolve(id, status) {
    setState({ savingId: id });
    try {
      await api.patch(`/manage/consultations/${id}`, { status });
      resource.reload();
      setState({ success: status === 'handled' ? 'Đã đánh dấu đã xử lý và đóng trao đổi.' : 'Đã mở lại trao đổi.' });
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
    <RequestState resource={resource.data ? { ...resource, loading: false } : resource}>
      {resource.data?.length ? <div className="consultation-inbox" aria-busy={resource.loading}>
        {resource.data.map(request => <ConsultationCard
          key={request.id}
          request={request}
          open={openId === request.id}
          onToggle={() => setOpenId(previous => previous === request.id ? null : request.id)}
          canWrite={canWrite}
          savingId={state.savingId}
          refreshingList={resource.loading}
          onStatusChange={resolve}
        />)}
      </div> : <EmptyState title="Chưa có yêu cầu phù hợp">Yêu cầu mới từ website sẽ xuất hiện trong hộp thư này.</EmptyState>}
      <Pagination meta={resource.meta} onChange={page => { const next = new URLSearchParams(params); next.set('page', page); setParams(next); }} />
    </RequestState>
  </>;
}

function ConsultationCard({ request, open, onToggle, canWrite, savingId, refreshingList, onStatusChange }) {
  const [reply, setReply] = useState('');
  const [privateLink, setPrivateLink] = useState('');
  const [state, setState] = useState({});
  const path = `/manage/consultations/${request.id}`;
  const { thread, connection, error, retry } = useConsultationThread({ id: request.id, operations: true, enabled: open });
  const status = thread?.status || request.status;
  const closed = status === 'handled';
  const hasAccessLink = Boolean(privateLink || thread?.has_access_link);
  const regionId = `consultation-thread-${request.id}`;
  const busy = Boolean(state.action || savingId || refreshingList);

  async function sendReply(event) {
    event.preventDefault();
    const message = reply.trim();
    if (!canWrite || closed || busy || !message) return;
    setState({ action: 'reply' });
    try {
      await api.post(`${path}/messages`, { message });
      setReply('');
      setState({ success: 'Đã gửi phản hồi vào phiếu tư vấn.' });
    } catch (error) {
      setState({ error: error.message });
    }
  }

  /** Khóa gốc chỉ được hiển thị khi vừa cấp, để nhân viên chia sẻ riêng với khách. */
  async function issueLink() {
    if (!canWrite || busy || !thread) return;
    if (hasAccessLink && !window.confirm('Cấp liên kết mới sẽ vô hiệu hóa liên kết cũ của khách. Bạn muốn tiếp tục?')) return;
    setState({ action: 'link' });
    try {
      const { data } = await api.post(`${path}/access-link`, { rotate: hasAccessLink });
      const link = buildConsultationThreadPath(data.id, data.access_key);
      setPrivateLink(new URL(link, window.location.origin).href);
      setState({ success: 'Đã cấp liên kết riêng cho khách.' });
    } catch (error) {
      setState({ error: error.message });
    }
  }

  async function copyLink() {
    setState({ action: 'copy' });
    try {
      await navigator.clipboard.writeText(privateLink);
      setState({ success: 'Đã sao chép liên kết.' });
    } catch {
      setState({ error: 'Hãy chọn liên kết trong ô và sao chép thủ công.' });
    }
  }

  return <article className="panel consultation-inbox-card">
    <div className="page-heading">
      <div><h2>{request.full_name}</h2><p className="muted">{consultationTopics[request.topic]} · {dateTime(request.created_at, true)}</p></div>
      <span className={`badge ${closed ? 'active' : 'pending'}`}>{consultationStatuses[status]}</span>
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
    <div className="button-row consultation-inbox-actions">
      <button className="button small" type="button" aria-expanded={open} aria-controls={regionId} disabled={busy} onClick={onToggle}>
        {open ? 'Ẩn trao đổi' : 'Mở trao đổi'}
      </button>
      {canWrite && <button className="button secondary small" type="button" disabled={busy || (open && !thread)} onClick={() => onStatusChange(request.id, closed ? 'pending' : 'handled')}>
        {savingId === request.id ? 'Đang lưu…' : closed ? 'Mở lại yêu cầu' : 'Đánh dấu đã xử lý'}
      </button>}
    </div>
    <section id={regionId} className="consultation-inbox-thread" aria-labelledby={`${regionId}-title`} hidden={!open}>
      {open && <>
        <div className="consultation-inbox-thread-header">
          <h3 id={`${regionId}-title`}>Trao đổi với khách</h3>
          {connection === 'reconnecting' && <p className="muted" role="status">Đang kết nối lại…</p>}
        </div>
        <Feedback {...state} />
        {!thread && connection === 'failed' && <>
          <Feedback error={error || 'Không thể mở cuộc trao đổi.'} />
          <button className="button secondary small" type="button" onClick={retry}>Thử kết nối lại</button>
        </>}
        {!thread && (connection === 'idle' || connection === 'connecting') && <p className="muted" role="status">Đang mở cuộc trao đổi…</p>}
        {thread && <>
          {thread.messages.length > 0 ? <ol className="consultation-inbox-history" aria-label="Các phản hồi" aria-live="polite" aria-relevant="additions">
            {thread.messages.map(entry => <li key={entry.id} className={entry.author === 'staff' ? 'is-staff' : undefined}>
              <div><strong>{entry.author === 'staff' ? 'Nhân viên' : 'Khách hàng'}</strong><small>{dateTime(entry.created_at, true)}</small></div>
              <p className="prose">{entry.message}</p>
            </li>)}
          </ol> : <p className="muted">Chưa có phản hồi.</p>}
          {closed ? <p className="muted">Trao đổi đã đóng.{canWrite && ' Mở lại yêu cầu để tiếp tục trả lời.'}</p> : canWrite && <form className="consultation-inbox-reply" onSubmit={sendReply}>
            <FormField as="textarea" name="message" label="Nội dung phản hồi" rows={4} required maxLength={CONSULTATION_REPLY_MAX_LENGTH} value={reply} onChange={event => setReply(event.target.value)} disabled={busy} />
            <button className="button small" type="submit" disabled={busy || !reply.trim()}>
              {state.action === 'reply' ? 'Đang gửi…' : 'Gửi phản hồi'}
            </button>
          </form>}
          {canWrite && <div className="consultation-inbox-share">
            <h3>Liên kết dành cho khách</h3>
            <p className="muted">Khách dùng liên kết riêng để đọc phản hồi và nhắn tiếp trên website. Chỉ chia sẻ liên kết với người gửi phiếu.</p>
            {!hasAccessLink && <p className="muted">Phiếu này chưa có liên kết. Hãy cấp một liên kết để gửi cho khách.</p>}
            {privateLink && <FormField label="Liên kết riêng" name="consultation_link" readOnly value={privateLink} onFocus={event => event.currentTarget.select()} />}
            <div className="button-row consultation-inbox-actions">
              {privateLink && <button className="button secondary small" type="button" disabled={busy} onClick={copyLink}>Sao chép liên kết</button>}
              <button className="button secondary small" type="button" disabled={busy} onClick={issueLink}>
                {state.action === 'link' ? 'Đang cấp liên kết…' : hasAccessLink ? 'Cấp liên kết mới' : 'Cấp liên kết cho khách'}
              </button>
            </div>
          </div>}
        </>}
      </>}
    </section>
  </article>;
}
