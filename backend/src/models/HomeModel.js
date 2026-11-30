const pool = require('../config/db');
const Content = require('./ContentModel');
const { sampleCustomerEmails, customerEmailPlaceholders } = require('../config/sampleData');
/** Bộ sưu tập trang chủ lấy từ nội dung đã xuất bản; Guest không cần tài khoản. */
async function overview() {
  const [[destinations], articles, [reviews]] = await Promise.all([
    pool.query(`SELECT d.destination,d.tour_count,d.min_price,t.slug,(SELECT image_url FROM tour_images WHERE tour_id=t.id ORDER BY is_featured DESC,sort_order,id LIMIT 1) AS image_url FROM (SELECT destination,COUNT(*) AS tour_count,MIN(base_price) AS min_price,MIN(id) AS first_id FROM tours WHERE status='active' AND tour_type='domestic' AND destination IS NOT NULL GROUP BY destination) d JOIN tours t ON t.id=d.first_id ORDER BY d.first_id LIMIT 6`),
    Content.articles({ page: 1, limit: 3, q: '' }),
    pool.query(`SELECT r.id,r.rating,r.comment,r.created_at,u.full_name AS customer_name,t.title AS tour_title,t.slug
      FROM reviews r JOIN users u ON u.id=r.customer_id JOIN tours t ON t.id=r.tour_id
      WHERE r.status='published' AND u.status='active' AND t.status='active'
        AND u.email NOT IN (${customerEmailPlaceholders})
      ORDER BY r.created_at DESC,r.id DESC LIMIT 3`, sampleCustomerEmails)
  ]);
  return { destinations, articles: articles.data, reviews };
}
module.exports = { overview };
