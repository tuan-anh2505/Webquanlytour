import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Feedback, RequestState } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { useResource } from '../../hooks/useResource';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { sitePolicies } from '../../services/commercialContent';

/** Biên tập một hồ sơ doanh nghiệp dùng chung cho trang công khai. */
export function CompanyPage() {
  const resource = useResource('/company');
  const { can } = useAuth();
  const [feedback, setFeedback] = useState({});
  const company = resource.data;

  async function save(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setFeedback({ saving: true });
    try {
      await api.put('/manage/company', data);
      resource.reload();
      setFeedback({ success: 'Đã lưu thông tin doanh nghiệp.' });
    } catch (error) {
      setFeedback({ error: error.message });
    }
  }

  return <>
    <h1>Thông tin doanh nghiệp</h1>
    <Feedback {...feedback} />
    <RequestState resource={resource}>
      <form className="panel" onSubmit={save}>
        <fieldset disabled={feedback.saving}>
          <div className="form-grid">
            <FormField label="Tên công ty" name="company_name" defaultValue={company?.company_name || ''} maxLength={200} required />
            <FormField label="Mã số thuế" name="tax_code" defaultValue={company?.tax_code || ''} maxLength={30} />
            <FormField label="Hotline" name="hotline" type="tel" defaultValue={company?.hotline || ''} maxLength={25} />
            <FormField label="Email tư vấn" name="email" type="email" defaultValue={company?.email || ''} maxLength={255} />
            <FormField label="Địa chỉ" name="address" defaultValue={company?.address || ''} maxLength={500} />
            <FormField label="Đường dẫn logo" name="logo_url" defaultValue={company?.logo_url || ''} maxLength={1024} />
          </div>
          <FormField label="Giới thiệu" name="introduction" as="textarea" rows={5} defaultValue={company?.introduction || ''} maxLength={15000} />
          <button className="button">{feedback.saving ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>
        </fieldset>
      </form>
    </RequestState>
    {can('articles.read') && <section className="panel section-spacer">
      <h2>Nội dung hỗ trợ khách</h2>
      <p>Để cập nhật một trang, tạo hoặc sửa bài viết đã xuất bản với slug tương ứng. Dùng nội dung do doanh nghiệp phê duyệt.</p>
      <ul>
        {sitePolicies.map(policy => <li key={policy.slug}>{policy.title} <code>policy-{policy.slug}</code></li>)}
        <li>Ưu đãi tour <code>policy-uu-dai</code></li>
      </ul>
      <Link className="button secondary" to="/admin/articles">Quản lý bài viết</Link>
    </section>}
  </>;
}
