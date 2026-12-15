-- Bổ sung hồ sơ tùy chọn cho Customer. Chạy một lần trên database của ứng dụng.
ALTER TABLE users
    ADD COLUMN date_of_birth DATE NULL,
    ADD COLUMN gender ENUM('male', 'female', 'other') NULL,
    ADD COLUMN document_type ENUM('id_card', 'passport') NULL,
    ADD COLUMN document_number VARCHAR(100) NULL;
