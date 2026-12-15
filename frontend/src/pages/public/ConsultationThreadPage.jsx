import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Feedback } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { useAuth } from '../../hooks/useAuth';
import { useConsultationThread } from '../../hooks/useConsultationThread';
import { usePageMeta } from '../../hooks/usePageMeta';
import { customerApi } from '../../services/api';
import { buildConsultationThreadPath, CONSULTATION_REPLY_MAX_LENGTH, consultationTopics, readConsultationThreadKey } from '../../services/consultation';
import { dateTime } from '../../services/format';
import './ConsultationThreadPage.css';

const invalidLinkMessage = 'Liên kết tư vấn không hợp lệ hoặc đã được thay thế.';

/** Khóa chỉ có trong fragment của liên kết và body gửi tới API trao đổi. */
export function ConsultationThreadPage() {
  const { id } = useParams();
  const { hash } = useLocation();
  const { user, loading } = useAuth();
  const accessKey = readConsultationThreadKey(hash);
  const validId = /^[1-9]\d{0,19}$/.test(id) && BigInt(id) <= 18446744073709551615n;
  usePageMeta({ title: 'Trao đổi tư vấn | Hành Trình', path: '/tu-van', index: false });

  const accountPath = buildConsultationThreadPath(id);
  const signInPath = '/login?next=' + encodeURIComponent(accountPath);
  let content;
  if (!validId || (hash && !accessKey)) content = <UnavailableLink />;
  else if (loading) content = <p role="status" className="muted">Đang kiểm tra tài khoản…</p>;
  else if (!user && !accessKey) content = <section className="panel">
    <p>Đăng nhập vào tài khoản của bạn để mở cuộc trao đổi từ thông báo.</p>
    <Link className="button" to={signInPath}>Đăng nhập</Link>
  </section>;
  else content = <Conversation key={`${id}:${user?.id || accessKey}`} id={id} accessKey={accessKey}
    customerId={user?.id} accountPath={accountPath} signInPath={signInPath} />;

  return <main className="container narrow page-space" aria-labelledby="consultation-thread-title">
    <h1 id="consultation-thread-title">Trao đổi tư vấn</h1>
    {content}
  </main>;
}

function UnavailableLink({ account = false }) {
  return <section className="panel">
    <Feedback error={account ? 'Không tìm thấy phiếu tư vấn trong tài khoản này.' : invalidLinkMessage} />
    {!account && <p>Mở lại liên kết đã lưu hoặc liên hệ công ty để nhận liên kết mới.</p>}
    <Link className="button secondary" to={account ? '/notifications' : '/lien-he'}>{account ? 'Về thông báo' : 'Liên hệ tư vấn'}</Link>
  </section>;
}

function Conversation({ id, accessKey, customerId, accountPath, signInPath }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState('');
  const [state, setState] = useState({});
  const account = !accessKey;
  const invalid = state.invalidMode === (accessKey || 'account');
  const { thread, connection, error, errorStatus, retry } = useConsultationThread({ id, accessKey, customerId, enabled: !invalid });
  const pendingRequest = useRef(null);
  useEffect(() => () => pendingRequest.current?.abort(), [accessKey]);

  async function submit(event) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || thread?.status !== 'pending' || pendingRequest.current) return;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setState({ sending: true });
    try {
      const path = `/consultations/${id}${account ? '/account' : ''}/messages`;
      const body = account ? { message } : { key: accessKey, message };
      await customerApi.post(path, body, { withSession: account, signal: controller.signal });
      if (controller.signal.aborted) return;
      setDraft('');
      setState({ success: 'Đã gửi tin nhắn.' });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({ error: error.message, invalidMode: error.status === 404 ? (accessKey || 'account') : null });
    } finally {
      if (pendingRequest.current === controller) pendingRequest.current = null;
    }
  }

  async function saveToAccount() {
    if (!accessKey || !customerId || pendingRequest.current) return;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setState({ saving: true });
    try {
      await customerApi.post(`/consultations/${id}/claim`, { key: accessKey }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setState({ saved: 'Đã lưu phiếu. Bạn có thể mở lại cuộc trao đổi từ thông báo khi có phản hồi.' });
      navigate(accountPath, { replace: true });
    } catch (error) {
      if (!controller.signal.aborted) setState({ saveError: error.message });
    } finally {
      if (pendingRequest.current === controller) pendingRequest.current = null;
    }
  }

  if (invalid || [401, 403, 404].includes(errorStatus)) return <UnavailableLink account={account} />;
  if (!thread) {
    if (connection === 'failed') return <section className="panel">
      <Feedback error={error || 'Không thể mở cuộc trao đổi.'} />
      <button className="button secondary" type="button" onClick={retry}>Thử kết nối lại</button>
    </section>;
    return <p role="status" className="muted">
      {connection === 'reconnecting' ? 'Đang kết nối lại cuộc trao đổi…' : 'Đang mở cuộc trao đổi…'}
    </p>;
  }

  const closed = thread.status === 'handled';
  const answered = thread.messages.some(message => message.author === 'staff');
  return <section className="panel consultation-conversation" aria-labelledby="consultation-topic-title">
    <header className="consultation-conversation-heading">
      <div>
        <h2 id="consultation-topic-title">{consultationTopics[thread.topic] || 'Yêu cầu tư vấn'}</h2>
        <span className={`badge ${closed ? 'closed' : answered ? 'open' : 'pending'}`}>
          {closed ? 'Đã kết thúc' : answered ? 'Đang trao đổi' : 'Chờ tư vấn'}
        </span>
      </div>
      {account && <Link className="text-button" to="/notifications">Về thông báo</Link>}
      {connection === 'reconnecting' && <p className="muted" role="status">Đang kết nối lại…</p>}
    </header>
    {accessKey && <div className="consultation-save-panel">
      <p className="muted">Lưu phiếu vào tài khoản để nhận thông báo khi nhân viên trả lời và mở lại cuộc trao đổi sau.</p>
      <Feedback error={state.saveError} />
      {customerId ? <button className="button secondary small" type="button" disabled={state.saving || state.sending} onClick={saveToAccount}>
        {state.saving ? 'Đang lưu…' : 'Lưu vào tài khoản'}
      </button> : <Link className="button secondary small" to={signInPath} state={{ consultationFragment: `#key=${accessKey}` }}>Đăng nhập để lưu phiếu</Link>}
    </div>}
    {account && <Feedback success={state.saved} />}
    <ol className="consultation-conversation-messages" aria-label="Nội dung trao đổi" aria-live="polite" aria-relevant="additions">
      <ThreadMessage author="customer" message={thread.message} createdAt={thread.created_at} />
      {thread.messages.map(message => <ThreadMessage key={message.id} author={message.author} message={message.message} createdAt={message.created_at} />)}
    </ol>
    <Feedback {...state} />
    {closed ? <p className="muted">Phiếu tư vấn đã kết thúc. <Link className="text-button" to="/lien-he">Gửi yêu cầu mới</Link></p>
      : <form onSubmit={submit}>
        <FormField label="Tin nhắn của bạn" name="message" as="textarea" rows={4} maxLength={CONSULTATION_REPLY_MAX_LENGTH}
          value={draft} onChange={event => setDraft(event.target.value)} disabled={state.sending} required />
        <button className="button" type="submit" disabled={state.sending || state.saving || !draft.trim()}>{state.sending ? 'Đang gửi…' : 'Gửi tin nhắn'}</button>
      </form>}
  </section>;
}

function ThreadMessage({ author, message, createdAt }) {
  const fromStaff = author === 'staff';
  return <li className={`consultation-conversation-message ${fromStaff ? 'from-staff' : 'from-customer'}`}>
    <div>
      <strong>{fromStaff ? 'Nhân viên tư vấn' : 'Bạn'}</strong>
      <time dateTime={createdAt?.replace(' ', 'T')}>{dateTime(createdAt, true)}</time>
    </div>
    <p>{message}</p>
  </li>;
}
