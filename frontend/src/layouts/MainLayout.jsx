import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import { CompanyContactLinks } from '../pages/public/CompanyInfoPage';
import { sitePolicies } from '../services/commercialContent';

/** Khung dành cho Guest/Customer; không công khai đường dẫn đăng nhập vận hành. */
export function MainLayout() {
  const { user, logout } = useAuth();
  const company = useResource('/company');
  const navigate = useNavigate();
  const name = company.data?.company_name || 'Hành Trình';
  function signOut() { logout(); navigate('/'); }
  return <>
    <a className="skip-link" href="#main">Chuyển tới nội dung</a>
    <header className="site-header"><div className="container header-inner">
      <Link className="brand" to="/" aria-label={`${name} - Trang chủ`}><span className="brand-mark" aria-hidden="true">✦</span><span>{name}<small>KHÁM PHÁ THEO CÁCH CỦA BẠN</small></span></Link>
      <nav className="main-nav" aria-label="Điều hướng chính"><NavLink to="/" end>Khám phá tour</NavLink><NavLink to="/articles">Cẩm nang</NavLink><NavLink to="/search">Tìm kiếm</NavLink>{user && <><NavLink to="/bookings">Booking của tôi</NavLink><NavLink to="/wishlist">Yêu thích</NavLink><NavLink to="/notifications">Thông báo</NavLink><NavLink to="/account">Tài khoản</NavLink></>}</nav>
      <div className="header-actions">{user ? <><span className="user-name">{user.full_name}</span><button className="text-button" onClick={signOut}>Đăng xuất</button></> : <><Link className="text-button" to="/login">Đăng nhập</Link><Link className="button small" to="/register">Đăng ký</Link></>}</div>
    </div></header>
    <nav className="container site-service-nav" aria-label="Tour và dịch vụ">
      <Link to="/?tour_type=domestic#tours">Tour trong nước</Link>
      <Link to="/?tour_type=international#tours">Tour quốc tế</Link>
      <Link to="/dich-vu/combo">Combo</Link>
      <Link to="/dich-vu/visa">Visa</Link>
      <Link to="/lien-he?topic=group">Tour đoàn</Link>
      <NavLink to="/uu-dai">Ưu đãi</NavLink>
      <NavLink to="/lien-he" end>Liên hệ</NavLink>
    </nav>
    <main id="main"><Outlet context={{ company: company.data }} /></main>
    <footer className="site-footer"><div className="container footer-grid">
      <div>
        <Link className="brand light" to="/gioi-thieu"><span className="brand-mark">✦</span>{name}</Link>
        {company.data?.address && <p>{company.data.address}</p>}
        <CompanyContactLinks company={company.data} />
        <div className="commercial-footer-links"><Link to="/gioi-thieu">Giới thiệu doanh nghiệp</Link><Link to="/lien-he">Liên hệ tư vấn</Link><Link to="/image-credits">Nguồn ảnh và video</Link></div>
        <p>© {new Date().getFullYear()} {name}</p>
      </div>
      <nav className="commercial-footer-links" aria-label="Hỗ trợ đặt tour">
        <strong>Hỗ trợ đặt tour</strong>
        {sitePolicies.map(policy => <Link key={policy.slug} to={'/chinh-sach/' + policy.slug}>{policy.title}</Link>)}
      </nav>
    </div></footer>
  </>;
}
