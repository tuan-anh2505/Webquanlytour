const pool = require('../config/db');
const Content = require('./ContentModel');
const { sampleCustomerEmails, customerEmailPlaceholders } = require('../config/sampleData');
/** Bộ sưu tập trang chủ lấy từ nội dung đã xuất bản; Guest không cần tài khoản. */
async function overview() {
  const [[destinations], articles, [reviews], [offers]] = await Promise.all([
    pool.query(`SELECT d.destination,d.tour_count,d.min_price,t.slug,
      (SELECT image_url FROM tour_images WHERE tour_id=t.id ORDER BY is_featured DESC,sort_order,id LIMIT 1) AS image_url
      FROM (
        SELECT t.destination,COUNT(DISTINCT t.id) AS tour_count,MIN(COALESCE(s.adult_price_override,t.base_price)) AS min_price,MIN(t.id) AS first_id
        FROM tours t JOIN tour_schedules s ON s.tour_id=t.id
        WHERE t.status='active' AND t.tour_type='domestic' AND t.destination IS NOT NULL
          AND s.status='open' AND s.departure_date>=CURRENT_TIMESTAMP AND s.booked_seats<s.max_capacity
        GROUP BY t.destination
      ) d JOIN tours t ON t.id=d.first_id ORDER BY d.first_id LIMIT 6`),
    Content.articles({ page: 1, limit: 3, q: '' }),
    pool.query(`SELECT r.id,r.rating,r.comment,r.created_at,u.full_name AS customer_name,t.title AS tour_title,t.slug
      FROM reviews r JOIN users u ON u.id=r.customer_id JOIN tours t ON t.id=r.tour_id
      WHERE r.status='published' AND u.status='active' AND t.status='active'
        AND u.email NOT IN (${customerEmailPlaceholders})
      ORDER BY r.created_at DESC,r.id DESC LIMIT 3`, sampleCustomerEmails),
    pool.query("SELECT title,summary FROM articles WHERE slug='policy-uu-dai' AND status='published' AND published_at<=CURRENT_TIMESTAMP LIMIT 1")
  ]);
  return { destinations, articles: articles.data, reviews, offer: offers[0] || null };
}
module.exports = { overview };
