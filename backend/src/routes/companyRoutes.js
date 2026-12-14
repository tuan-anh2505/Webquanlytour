const express = require('express');
const pool = require('../config/db');
const Tour = require('../models/TourModel');
const { authenticateOperations, requireRoles, requirePermission } = require('../middlewares/auth');
const { allowFields, objectBody, text, phone, email, validationError } = require('../validators/authValidator');
const { imageUrl } = require('../validators/tourValidator');

const router = express.Router();
const fields = ['company_name', 'logo_url', 'email', 'hotline', 'address', 'tax_code', 'introduction'];

/** Chuẩn hóa hồ sơ công khai trước khi lưu dòng id=1. */
function profile(body) {
  allowFields(objectBody(body), fields);
  const hotline = phone(body.hotline);
  if (hotline && !/^\+?\d{6,15}$/.test(hotline.replace(/[\s().-]/g, ''))) {
    throw validationError('Hotline cần có từ 6 đến 15 chữ số, có thể bắt đầu bằng dấu +.', 'hotline');
  }
  return {
    company_name: text(body.company_name, 'Tên công ty', { max: 200 }),
    logo_url: body.logo_url ? imageUrl(body.logo_url) : null,
    email: body.email ? email(body.email) : null,
    hotline,
    address: text(body.address, 'Địa chỉ', { required: false, max: 500 }),
    tax_code: text(body.tax_code, 'Mã số thuế', { required: false, max: 30 }),
    introduction: text(body.introduction, 'Giới thiệu', { required: false, max: 15000 })
  };
}

// PUT lưu trọn bộ hồ sơ, đồng thời hỗ trợ database chưa có dòng singleton.
router.put('/', authenticateOperations, requireRoles('admin', 'staff'), requirePermission('company.write'), async (req, res) => {
  const data = profile(req.body);
  const values = fields.map(key => data[key]);
  await pool.query(`INSERT INTO company_profile (id,${fields.join(',')}) VALUES (1,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE ${fields.map(key => `${key}=?`).join(',')}`, [...values, ...values]);
  res.json({ data: await Tour.company() });
});

module.exports = router;
