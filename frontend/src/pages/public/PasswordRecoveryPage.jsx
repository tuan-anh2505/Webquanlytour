import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Feedback } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { useAuth } from '../../hooks/useAuth';
import { usePageMeta } from '../../hooks/usePageMeta';
import { customerApi } from '../../services/api';
import { readResetToken, safeReturnTo } from '../../services/navigation';

const invalidLink = 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.';
const anonymous = { withSession: false };

function RecoveryLayout({ title, children }) {
  return <div className="container narrow page-space">
    <section className="auth-card" aria-labelledby="password-recovery-title">
      <h1 id="password-recovery-title">{title}</h1>
      {children}
    </section>
  </div>;
}

export function ForgotPasswordPage() {
  const [params] = useSearchParams();
  const next = safeReturnTo(params.get('next'));
  const loginPath = '/login?' + new URLSearchParams({ next });
  const [state, setState] = useState({});
  usePageMeta({ title: 'Quên mật khẩu | Hành Trình', path: '/forgot-password', index: false });

  async function submit(event) {
    event.preventDefault();
    if (state.saving) return;
    const email = new FormData(event.currentTarget).get('email').trim();
    setState({ saving: true });
    try {
      const { message } = await customerApi.post('/auth/forgot-password', { email }, anonymous);
      setState({ success: message || 'Nếu email thuộc tài khoản đủ điều kiện, bạn sẽ nhận được liên kết đặt lại mật khẩu.' });
    } catch (error) {
      setState({ error: error.status === 503 ? 'Dịch vụ gửi email tạm thời chưa khả dụng. Vui lòng thử lại sau.' : error.message });
    }
  }

  return <RecoveryLayout title="Quên mật khẩu">
    <p className="muted">Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.</p>
    <Feedback {...state} />
    {state.success && <p className="muted">Hãy kiểm tra hộp thư đến và thư rác.</p>}
    <form onSubmit={submit}>
      <FormField label="Email" name="email" type="email" autoComplete="email" maxLength={255} required disabled={state.saving} />
      <button className="button wide" disabled={state.saving}>{state.saving ? 'Đang gửi…' : 'Gửi liên kết đặt lại mật khẩu'}</button>
    </form>
    <p className="auth-switch"><Link to={loginPath}>Quay lại đăng nhập</Link></p>
  </RecoveryLayout>;
}

export function ResetPasswordPage() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [token, setToken] = useState(() => readResetToken(hash));
  const [attempt, setAttempt] = useState(0);
  const [verification, setVerification] = useState({});
  const [submission, setSubmission] = useState({});
  const verified = verification.token === token && verification.valid;
  usePageMeta({ title: 'Đặt lại mật khẩu | Hành Trình', path: '/reset-password', index: false });

  useEffect(() => {
    if (!hash) return;
    setToken(readResetToken(hash));
    navigate({ pathname, search }, { replace: true });
  }, [hash, pathname, search, navigate]);

  // Mã chỉ nằm trong bộ nhớ của trang. Kiểm tra liên kết không thay đổi tài khoản.
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setVerification({});
    setSubmission({});
    customerApi.post('/auth/reset-password/verify', { token }, { ...anonymous, signal: controller.signal })
      .then(() => { if (!controller.signal.aborted) setVerification({ token, valid: true }); })
      .catch(error => {
        if (controller.signal.aborted) return;
        const invalid = [400, 403, 404, 410].includes(error.status);
        setVerification({ token, invalid, error: invalid ? invalidLink : error.message });
      });
    return () => controller.abort();
  }, [token, attempt]);

  async function submit(event) {
    event.preventDefault();
    if (!verified || submission.saving) return;
    const fields = new FormData(event.currentTarget);
    const password = fields.get('password');
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      setSubmission({ error: 'Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte UTF-8.' });
      return;
    }
    if (password !== fields.get('confirmation')) {
      setSubmission({ error: 'Hai mật khẩu chưa khớp.' });
      return;
    }
    setSubmission({ saving: true });
    try {
      await customerApi.post('/auth/reset-password', { token, password }, anonymous);
      setToken('');
      logout();
      navigate('/login', { replace: true, state: { passwordReset: true } });
    } catch (error) {
      setSubmission({ error: error.message || 'Không thể đặt lại mật khẩu. Vui lòng thử lại.' });
    }
  }

  return <RecoveryLayout title="Đặt lại mật khẩu">
    {!token && <Feedback error={invalidLink} />}
    {token && verification.token !== token && <p role="status">Đang kiểm tra liên kết…</p>}
    {token && verification.token === token && verification.error && <>
      <Feedback error={verification.error} />
      {!verification.invalid && <button type="button" className="button secondary" onClick={() => setAttempt(value => value + 1)}>Kiểm tra lại</button>}
    </>}
    {verified && <form onSubmit={submit}>
      <Feedback error={submission.error} />
      <FormField label="Mật khẩu mới" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} hint="Ít nhất 8 ký tự và tối đa 72 byte UTF-8." required disabled={submission.saving} />
      <FormField label="Nhập lại mật khẩu mới" name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={72} required disabled={submission.saving} />
      <button className="button wide" disabled={submission.saving}>{submission.saving ? 'Đang lưu…' : 'Lưu mật khẩu mới'}</button>
    </form>}
    <p className="auth-switch"><Link to="/forgot-password">Yêu cầu liên kết mới</Link></p>
  </RecoveryLayout>;
}
