-- Proje istatistikleri geçmişi tablosu
CREATE TABLE IF NOT EXISTS project_statistics_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    connected_clients INT DEFAULT 0,
    total_messages INT DEFAULT 0,
    snapshot_time DATETIME NOT NULL,
    period_type ENUM('5min', 'hourly', 'daily') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_project_snapshot (project_id, snapshot_time),
    INDEX idx_project_period (project_id, period_type, snapshot_time),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Eski kayıtları temizlemek için otomatik cleanup
-- 5 dakikalık kayıtları 2 saat sonra sil
-- Saatlik kayıtları 48 saat sonra sil
-- Günlük kayıtları 30 gün sonra sil
