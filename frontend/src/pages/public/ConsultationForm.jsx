import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Feedback } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { useResource } from '../../hooks/useResource';
import { api } from '../../services/api';
import { consultationTopics } from '../../services/consultation';
import '../../components/Consultation.css';

/** Dùng chung biểu mẫu cho trang liên hệ, trang dịch vụ và lời mời tư vấn từ chi tiết tour. */
export function ConsultationForm({ topic }) {
  const [params] = useSearchParams();
  const requestedTopic = topic || params.get('topic');
  const selectedTopic = Object.hasOwn(consultationTopics, requestedTopic) ? requestedTopic : 'tour';
  const requestedTour = params.get('tour');
  const tourId = /^[1-9]\d{0,19}$/.test(requestedTour || '') ? requestedTour : null;
  return <ConsultationFields key={`${selectedTopic}-${tourId}`} topic={selectedTopic} tourId={tourId} />;
}

function ConsultationFields({ topic, tourId }) {
  const tour = useResource(tourId ? '/tours/' + tourId : null);
  const [selectedTopic, setSelectedTopic] = useState(topic);
  const [state, setState] = useState({});
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (!values.phone.trim() && !values.email.trim()) {
      setState({ error: 'Bạn cần nhập số điện thoại hoặc email để chúng tôi liên hệ.' });
      return;
    }
    setState({ saving: true });
    try {
      await api.post('/consultations', {
        ...values,
        consent: values.consent === 'on',
        group_size: values.group_size ? Number(values.group_size) : null,
        tour_id: tour.data?.id ?? null,
      });
      form.reset();
      setSelectedTopic(topic);
      setState({ success: 'Đã nhận yêu cầu. Công ty sẽ phản hồi qua thông tin liên hệ bạn cung cấp.' });
    } catch (error) {
      setState({ error: error.message });
    }
  }

  return <section className="panel" aria-labelledby="consultation-heading">
    <h2 id="consultation-heading">Gửi yêu cầu tư vấn</h2>
    {tour.data && <p>Tour quan tâm <Link to={`/tours/${encodeURIComponent(tour.data.slug)}`}>{tour.data.title}</Link></p>}
    {tourId && tour.error && <p className="muted">Tour đã chọn hiện chưa mở. Bạn vẫn có thể gửi yêu cầu cho điểm đến này.</p>}
    <Feedback {...state} />
    <form onSubmit={submit}>
      <fieldset className="consultation-fields" disabled={state.saving || Boolean(tourId && tour.loading)}>
        <div className="form-grid">
          <FormField label="Chủ đề" name="topic" as="select" value={selectedTopic} onChange={event => setSelectedTopic(event.target.value)} required>
            {Object.entries(consultationTopics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </FormField>
          <FormField label="Họ tên" name="full_name" autoComplete="name" maxLength={150} required />
          <FormField label="Số điện thoại" name="phone" type="tel" autoComplete="tel" maxLength={25} aria-describedby="consultation-contact" />
          <FormField label="Email" name="email" type="email" autoComplete="email" maxLength={255} aria-describedby="consultation-contact" />
        </div>
        <p className="muted" id="consultation-contact">Nhập ít nhất một trong hai cách để công ty liên hệ.</p>
        <div className="form-grid">
          <FormField label="Điểm đến quan tâm" name="destination" maxLength={150} />
          <FormField label="Ngày đi dự kiến" name="travel_date" type="date" min={today} />
          {selectedTopic !== 'visa' && <FormField label="Số khách dự kiến" name="group_size" type="number" inputMode="numeric" min={1} max={1000} step="1" />}
        </div>
        <FormField label="Nhu cầu cần tư vấn" name="message" as="textarea" rows="4" maxLength={1500} required hint="Ví dụ điểm đón, mức chi, lịch đi hoặc loại visa bạn quan tâm." />
        <label className="checkbox booking-consent">
          <input name="consent" type="checkbox" required />
          <span>Tôi đồng ý để công ty dùng thông tin trên để phản hồi yêu cầu này. <Link to="/chinh-sach/bao-mat">Thông tin về quyền riêng tư</Link></span>
        </label>
        <button className="button" type="submit">{state.saving ? 'Đang gửi…' : 'Gửi yêu cầu'}</button>
      </fieldset>
    </form>
  </section>;
}
