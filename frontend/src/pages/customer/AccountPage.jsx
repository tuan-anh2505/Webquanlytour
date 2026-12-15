import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { customerApi } from '../../services/api';
import { customerProfilePath, travelerIdentity, updateTravelerField } from '../../services/customerProfile';
import { dateTime, statusLabels } from '../../services/format';
import { Feedback, RequestState } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { PassengerIdentityFields } from '../../components/PassengerIdentityFields';

/** Chỉ nạp hồ sơ riêng trong màn hình cần sử dụng thông tin hành khách. */
export function AccountPage() {
  const { user, setUser } = useAuth();
  return <CustomerProfilePage key={user.id} user={user} setUser={setUser} />;
}

function CustomerProfilePage({ user, setUser }) {
  const profile = useResource(customerProfilePath);
  return <div className="container narrow page-space">
    <span className="eyebrow">KHÔNG GIAN CỦA BẠN</span>
    <h1>Thông tin tài khoản</h1>
    <p className="muted">Quản lý thông tin liên hệ và thông tin điền sẵn khi đặt tour.</p>
    <div className="panel">
      <RequestState resource={profile}>
        {profile.data && <ProfileForm user={user} setUser={setUser} profile={profile.data} />}
      </RequestState>
    </div>
    <div className="subtle-panel">
      <h2>Hành trình tiếp theo</h2>
      <p>Khám phá các tour đang mở và chọn lịch khởi hành phù hợp.</p>
      <div className="button-row"><Link className="text-button" to="/bookings">Booking của tôi</Link><Link className="text-button" to="/">Xem tour</Link></div>
    </div>
  </div>;
}

function ProfileForm({ user, setUser, profile }) {
  const [fields, setFields] = useState(() => ({
    full_name: profile.full_name ?? user.full_name,
    phone: profile.phone ?? '',
    ...travelerIdentity(profile)
  }));
  const [state, setState] = useState({});
  const available = profile.profile_available;

  function change(field, value) {
    setFields(current => updateTravelerField(current, field, value));
    if (state.error || state.success) setState({});
  }

  async function submit(event) {
    event.preventDefault();
    if (state.saving) return;
    const { full_name, phone, date_of_birth, gender, document_type, document_number } = fields;
    const contact = { full_name: full_name.trim(), phone: phone.trim() || null };
    const identity = {
      date_of_birth: date_of_birth || null,
      gender: gender || null,
      document_type: document_type || null,
      document_number: document_number.trim() || null
    };
    if (available && Boolean(identity.document_type) !== Boolean(identity.document_number)) {
      setState({ error: 'Vui lòng nhập cả loại và số giấy tờ, hoặc để trống cả hai.' });
      return;
    }
    setState({ saving: true });
    try {
      const { data } = available
        ? await customerApi.put(customerProfilePath, { ...contact, ...identity })
        : await customerApi.patch('/auth/me', contact);
      setUser(current => current?.id === user.id ? { ...current, full_name: data.full_name, phone: data.phone } : current);
      setFields({ full_name: data.full_name, phone: data.phone ?? '', ...travelerIdentity(data) });
      setState({ success: 'Đã cập nhật thông tin tài khoản.' });
    } catch (error) {
      setState({ error: error.message || 'Không thể cập nhật thông tin tài khoản.' });
    }
  }

  return <form onSubmit={submit}>
    <Feedback {...state} />
    <fieldset disabled={state.saving}>
      <FormField label="Họ và tên" name="full_name" value={fields.full_name} onChange={event => change('full_name', event.target.value)} maxLength={150} autoComplete="name" required />
      <FormField label="Số điện thoại" name="phone" type="tel" value={fields.phone} onChange={event => change('phone', event.target.value)} maxLength={25} autoComplete="tel" />
      <h2>Thông tin hành khách</h2>
      {available ? <>
        <p className="muted">Các mục đã lưu sẽ được điền sẵn cho hành khách đầu tiên khi bạn đặt tour.</p>
        <div className="form-grid"><PassengerIdentityFields passenger={fields} onChange={change} namePrefix="profile" /></div>
      </> : <p className="muted">Bạn có thể lưu họ tên và số điện thoại. Các trường hành khách có thể lưu sau khi cập nhật cơ sở dữ liệu.</p>}
      <dl className="profile-details">
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Vai trò</dt><dd>{statusLabels[user.role]}</dd></div>
        <div><dt>Ngày tham gia</dt><dd>{dateTime(user.created_at)}</dd></div>
      </dl>
      <button className="button">{state.saving ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
    </fieldset>
  </form>;
}
