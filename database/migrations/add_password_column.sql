-- password kolonunu ekle
-- Eğer kolon zaten varsa hata verecek, bu durumda migration'ı atlayabilirsiniz
ALTER TABLE users 
ADD COLUMN password VARCHAR(255) NOT NULL AFTER name;
