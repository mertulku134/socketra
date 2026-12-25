-- Yönetim (admin) paneli için: admin kullanıcı bayrağı ve genel ayarlar tablosu.

-- users tablosuna admin bayrağı
ALTER TABLE users ADD COLUMN is_admin TINYINT(1) NOT NULL DEFAULT 0;

-- Genel ayarlar (örn. CORS origin listesi) key/value olarak tutulur.
CREATE TABLE IF NOT EXISTS settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(100) NOT NULL UNIQUE,
    setting_value TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Kendinizi admin yapmak için (e-postanızı yazın):
-- UPDATE users SET is_admin = 1 WHERE email = 'siz@ornek.com';
