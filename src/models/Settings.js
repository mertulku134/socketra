const { pool } = require('../config/mysql');
const logger = require('../config/logger');

const CORS_KEY = 'cors_origins';

class Settings {
    static async get(key) {
        try {
            const [rows] = await pool.execute(
                'SELECT setting_value FROM settings WHERE setting_key = ?',
                [key]
            );
            return rows[0] ? rows[0].setting_value : null;
        } catch (error) {
            logger.error('Settings get hatası:', error);
            throw error;
        }
    }

    static async set(key, value) {
        try {
            await pool.execute(
                `INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = CURRENT_TIMESTAMP`,
                [key, value]
            );
            return true;
        } catch (error) {
            logger.error('Settings set hatası:', error);
            throw error;
        }
    }

    // CORS origin listesi JSON dizi olarak saklanır.
    static async getCorsOrigins() {
        const raw = await this.get(CORS_KEY);
        if (!raw) return [];
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            logger.warn('Settings getCorsOrigins parse hatası; boş liste döndürülüyor.');
            return [];
        }
    }

    static async setCorsOrigins(origins) {
        const clean = Array.isArray(origins)
            ? [...new Set(origins.map((o) => String(o).trim()).filter(Boolean))]
            : [];
        await this.set(CORS_KEY, JSON.stringify(clean));
        return clean;
    }
}

module.exports = Settings;
