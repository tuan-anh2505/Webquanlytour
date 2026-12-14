import { Link, useOutletContext, useParams } from 'react-router-dom';
import { Feedback } from '../../components/Feedback';
import { usePageMeta } from '../../hooks/usePageMeta';
import { useResource } from '../../hooks/useResource';
import { contactLinks, sitePolicies } from '../../services/commercialContent';
import { ArticleBody } from './ArticlesPage';
import { ConsultationForm } from './ConsultationForm';
import './CompanyInfoPage.css';

export function CompanyContactLinks({ company }) {
  return <ul className="company-contact-links">{contactLinks(company).map(link => <li key={link.href}>
    <a href={link.href} {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{link.label}</a>
  </li>)}</ul>;
}

export function CompanyInfoPage({ contact = false }) {
  const { company } = useOutletContext();
  const name = company?.company_name || 'Hành Trình';
  const title = contact ? 'Liên hệ tư vấn' : `Về ${name}`;
  usePageMeta({ title: `${title} | ${name}`, description: company?.introduction || 'Thông tin và kênh tư vấn tour du lịch.', path: contact ? '/lien-he' : '/gioi-thieu' });

  return <div className="container page-space company-info-page">
    <h1>{title}</h1>
    <div className="company-info-grid">
      <section className="panel">
        {company?.logo_url && <img className="company-profile-logo" src={company.logo_url} alt={name} />}
        {contact && <h2>{name}</h2>}
        {company?.introduction && <p className="prose">{company.introduction}</p>}
        <dl className="profile-details">
          {company?.address && <div><dt>Địa chỉ</dt><dd>{company.address}</dd></div>}
          {company?.tax_code && <div><dt>Mã số thuế</dt><dd>{company.tax_code}</dd></div>}
        </dl>
        <CompanyContactLinks company={company} />
        {!contact && <Link className="button secondary" to="/lien-he">Gửi yêu cầu tư vấn</Link>}
      </section>
      {contact && <ConsultationForm />}
    </div>
  </div>;
}

export function TravelServicePage({ topic }) {
  const visa = topic === 'visa';
  const title = visa ? 'Tư vấn visa' : 'Tư vấn combo du lịch';
  usePageMeta({ title: title + ' | Hành Trình', path: visa ? '/dich-vu/visa' : '/dich-vu/combo' });
  return <div className="container page-space company-info-page">
    <h1>{title}</h1>
    <div className="company-info-grid">
      <section className="panel">
        <h2>{visa ? 'Thông tin để bắt đầu' : 'Chọn dịch vụ cho chuyến đi'}</h2>
        <p>{visa ? 'Cho biết quốc gia đến, mục đích chuyến đi và ngày dự kiến để trao đổi về hồ sơ cần chuẩn bị.' : 'Cho biết điểm đến, ngày đi, số người và nhu cầu về di chuyển hoặc lưu trú để nhận tư vấn phù hợp.'}</p>
        {visa ? <p>Chỉ gửi thông tin liên hệ và nhu cầu tại đây. Giấy tờ cá nhân được trao đổi qua kênh do doanh nghiệp xác nhận.</p> : <Link className="button secondary" to="/?category_slug=combo#tours">Xem danh mục combo</Link>}
      </section>
      <ConsultationForm key={topic} topic={topic} />
    </div>
  </div>;
}

export function SitePolicyPage() {
  const { slug } = useParams();
  const policy = sitePolicies.find(item => item.slug === slug);
  const resource = useResource(policy ? `/articles/policy-${slug}` : null);
  const article = resource.data?.slug === `policy-${slug}` ? resource.data : null;
  usePageMeta({ title: (article?.title || policy?.title || 'Trang chưa có nội dung') + ' | Hành Trình', path: `/chinh-sach/${slug}`, index: Boolean(article) });
  if (!policy) return <div className="container page-space"><h1>Không tìm thấy trang</h1><Link to="/">Về trang chủ</Link></div>;

  return <div className="container narrow page-space company-info-page">
    <h1>{article?.title || policy.title}</h1>
    {resource.error && resource.errorStatus !== 404 && <Feedback error={resource.error} />}
    {article ? <ArticleBody content={article.content} /> : <div className="company-policy-copy">
      {policy.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
    </div>}
    <Link className="button secondary" to="/lien-he">Liên hệ hỗ trợ</Link>
  </div>;
}

export function TravelOffersPage() {
  const resource = useResource('/articles/policy-uu-dai');
  const offer = resource.data;
  usePageMeta({ title: (offer?.title || 'Ưu đãi tour') + ' | Hành Trình', description: offer?.summary || '', path: '/uu-dai', index: Boolean(offer) });
  return <div className="container narrow page-space company-info-page">
    <h1>{offer?.title || 'Ưu đãi tour'}</h1>
    {resource.loading && <p role="status">Đang tải ưu đãi…</p>}
    {resource.errorStatus === 404 && <p>Hiện chưa có ưu đãi công bố.</p>}
    {resource.error && resource.errorStatus !== 404 && <Feedback error={resource.error} />}
    {offer && <>{offer.summary && <p className="lead">{offer.summary}</p>}<ArticleBody content={offer.content} /></>}
    <Link className="button secondary" to="/#tours">Xem các tour</Link>
  </div>;
}
