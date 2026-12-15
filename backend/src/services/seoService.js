const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('../config/db');
const Tour = require('../models/TourModel');
const Content = require('../models/ContentModel');
const { getMailConfig } = require('../config/mail');

/** Escape dữ liệu DB khi viết vào HTML/XML; JSON-LD còn escape dấu < để chặn đóng script. */
function escape(value = '') { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
function jsonLd(value) { return JSON.stringify(value).replace(/</g, '\\u003c'); }
function siteUrl() { return getMailConfig().siteUrl; }

const companyPages = new Map([
  ['/gioi-thieu', 'Giới thiệu doanh nghiệp'], ['/lien-he', 'Liên hệ tư vấn'],
  ['/dich-vu/combo', 'Tư vấn combo du lịch'], ['/dich-vu/visa', 'Tư vấn visa']
]);
const privateConsultationPath = /^\/tu-van\/[1-9]\d{0,19}\/?$/;
const policySlugs = new Set(['dat-tour', 'hoan-huy', 'thanh-toan', 'dieu-khoan', 'bao-mat']);
function managedPageSlug(route) {
  if (route === '/uu-dai') return 'policy-uu-dai';
  const match = /^\/chinh-sach\/([a-z-]+)$/.exec(route);
  return match && policySlugs.has(match[1]) ? `policy-${match[1]}` : null;
}
function articlePath(slug) {
  if (slug === 'policy-uu-dai') return '/uu-dai';
  if (slug.startsWith('policy-') && policySlugs.has(slug.slice(7))) return '/chinh-sach/' + slug.slice(7);
  return '/articles/' + encodeURIComponent(slug);
}

/** Hiển thị tiêu đề và đoạn văn trong cùng định dạng văn bản thuần với trang React. */
function articleBody(content) {
  return String(content || '').trim().split(/\r?\n(?:[ \t]*\r?\n)+/).map(block => {
    const heading = /^## ([^\r\n]+)$/.exec(block);
    if (heading) return `<h2>${escape(heading[1])}</h2>`;
    return `<p>${escape(block).replace(/\r?\n/g, '<br>')}</p>`;
  }).join('');
}

/** Metadata theo cùng dữ liệu công khai với người dùng, không cloaking theo User-Agent. */
async function metadata(route) {
  const company = await Tour.company();
  const name = company?.company_name || 'Hành Trình';
  const base = siteUrl();
  const result = { title: name, description: company?.introduction?.slice(0, 300) || 'Khám phá tour du lịch, lịch khởi hành và hành trình phù hợp.', canonical: base + route, index: ['/', '/articles'].includes(route), content: '', data: { '@context': 'https://schema.org', '@type': 'WebSite', name, url: base } };
  const tourMatch = /^\/tours\/([a-zA-Z0-9_-]+)$/.exec(route);
  const articleMatch = /^\/articles\/([a-zA-Z0-9_-]+)$/.exec(route);
  const managedSlug = managedPageSlug(route);
  if (tourMatch) {
    const tour = await Tour.publicDetail(tourMatch[1]);
    result.title = `${tour.meta_title || tour.title} | ${name}`;
    result.description = tour.meta_description || tour.summary || tour.description?.slice(0, 300) || tour.title;
    result.canonical = `${base}/tours/${encodeURIComponent(tour.slug)}`;
    result.image = tour.images[0]?.image_url;
    result.index = true;
    result.content = `<h1>${escape(tour.title)}</h1><p>${escape(tour.summary || '')}</p><p>${escape(tour.description || '')}</p>`;
    result.data = { '@context': 'https://schema.org', '@type': 'TouristTrip', name: tour.title, description: result.description, url: result.canonical };
  } else if (companyPages.has(route)) {
    const title = companyPages.get(route);
    result.title = `${title} | ${name}`;
    result.index = true;
    result.content = `<h1>${escape(title)}</h1>${route === '/gioi-thieu' ? `<p>${escape(company?.introduction || '')}</p>` : ''}`;
  } else if (articleMatch || managedSlug) {
    let article;
    try { article = await Content.article(managedSlug || articleMatch[1]); }
    catch (error) { if (managedSlug && error.status === 404) return result; throw error; }
    result.title = `${article.meta_title || article.title} | ${name}`;
    result.description = article.meta_description || article.summary || article.content.slice(0, 300);
    result.canonical = base + articlePath(article.slug);
    result.image = article.cover_image_url;
    result.index = true;
    result.content = `<article><h1>${escape(article.title)}</h1><p>${escape(article.summary || '')}</p>${articleBody(article.content)}</article>`;
    result.data = { '@context': 'https://schema.org', '@type': 'Article', headline: article.title, description: result.description, mainEntityOfPage: result.canonical, author: { '@type': 'Person', name: article.author_name }, ...(article.cover_image_url ? { image: article.cover_image_url } : {}), ...(article.published_at ? { datePublished: article.published_at.replace(' ', 'T') + '+07:00' } : {}) };
  } else if (route === '/articles') {
    result.title = `Tin tức & cẩm nang | ${name}`;
  } else if (privateConsultationPath.test(route)) {
    result.title = `Trao đổi tư vấn | ${name}`;
  }
  return result;
}

/** Chèn meta vào bản build React để crawler nhận được nội dung ngay cả trước khi chạy JS. */
function render(template, meta) {
  let imageTag = '';
  try { const image = meta.image ? new URL(meta.image, siteUrl()) : null; if (image && ['http:', 'https:'].includes(image.protocol)) imageTag = `<meta property="og:image" content="${escape(image.href)}">`; } catch {}
  const clean = template.replace(/<title>[\s\S]*?<\/title>/i, '').replace(/<meta\s+[^>]*name=["']description["'][^>]*>/gi, '').replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>/gi, '');
  const head = `<title>${escape(meta.title)}</title><meta name="description" content="${escape(meta.description)}"><meta name="robots" content="${meta.index ? 'index,follow' : 'noindex,nofollow'}"><link rel="canonical" href="${escape(meta.canonical)}"><meta property="og:title" content="${escape(meta.title)}"><meta property="og:description" content="${escape(meta.description)}"><meta property="og:url" content="${escape(meta.canonical)}"><meta property="og:type" content="${meta.data?.['@type'] === 'Article' ? 'article' : 'website'}">${imageTag}<script type="application/ld+json" id="page-jsonld">${jsonLd(meta.data)}</script>`;
  return clean.replace('</head>', head + '</head>').replace('<div id="root"></div>', `<div id="root">${meta.content || ''}</div>`);
}

/** Sitemap chỉ gồm tour active và bài published đúng thời điểm, không có trang quản trị. */
async function sitemap() {
  const [[tours], [articles]] = await Promise.all([
    pool.query("SELECT slug,updated_at FROM tours WHERE status='active' ORDER BY id LIMIT 20000"),
    pool.query("SELECT slug,updated_at FROM articles WHERE status='published' AND published_at<=CURRENT_TIMESTAMP ORDER BY id LIMIT 20000")
  ]);
  const entries = [{ path: '/' }, { path: '/articles' }, ...[...companyPages.keys()].map(path => ({ path })), ...tours.map(row => ({ path: '/tours/' + encodeURIComponent(row.slug), updated: row.updated_at })), ...articles.map(row => ({ path: articlePath(row.slug), updated: row.updated_at }))];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map(entry => `<url><loc>${escape(siteUrl() + entry.path)}</loc>${entry.updated ? `<lastmod>${escape(String(entry.updated).slice(0, 10))}</lastmod>` : ''}</url>`).join('')}</urlset>`;
}

/** SEO endpoints luôn có; phục vụ HTML từ dist khi chủ động bật SERVE_FRONTEND. */
function attach(app) {
  app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nDisallow: /api/\nDisallow: /admin\nDisallow: /account\nDisallow: /bookings\nDisallow: /booking/\nDisallow: /payments/\nDisallow: /reset-password\nSitemap: ${siteUrl()}/sitemap.xml\n`));
  app.get('/sitemap.xml', async (req, res) => res.type('application/xml').send(await sitemap()));
  app.get('/api/site-config', (req, res) => res.json({ data: { site_url: siteUrl() } }));
  if (process.env.SERVE_FRONTEND !== 'true') return;
  const dist = path.resolve(__dirname, '../../../frontend/dist');
  app.use('/assets', require('express').static(path.join(dist, 'assets'), { fallthrough: false, index: false }));
  app.use('/images', require('express').static(path.join(dist, 'images'), { fallthrough: false, index: false }));
  app.use('/media', require('express').static(path.join(dist, 'media'), { fallthrough: false, index: false }));
  app.get('/image-credits.json', (req,res) => res.sendFile(path.join(dist,'image-credits.json')));
  app.get(/^(?!\/api(?:\/|$)|\/assets(?:\/|$)|\/images(?:\/|$)|\/media(?:\/|$)).*/, async (req, res, next) => {
    try {
      const template = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
      const meta = await metadata(req.path);
      const isPrivateConsultation = privateConsultationPath.test(req.path);
      const known = meta.index || managedPageSlug(req.path) || isPrivateConsultation || ['/search','/image-credits'].includes(req.path) || /^\/(login|register|forgot-password|reset-password|account|bookings|booking|payments|admin|operations|wishlist|notifications)(\/|$)/.test(req.path);
      if (req.path === '/reset-password' || isPrivateConsultation) res.set('Referrer-Policy', 'no-referrer');
      res.status(known ? 200 : 404).type('html').send(render(template, meta));
    } catch (error) { next(error); }
  });
}

module.exports = { attach, metadata, render, sitemap, escape, jsonLd, siteUrl };
