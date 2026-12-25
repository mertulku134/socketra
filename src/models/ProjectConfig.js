const { pool } = require('../config/mysql');
const logger = require('../config/logger');

class ProjectConfig {
    static async getByProjectId(projectId) {
        try {
            const [rows] = await pool.execute(
                'SELECT config_key, config_value FROM project_configs WHERE project_id = ?',
                [projectId]
            );
            const config = {};
            rows.forEach(row => {
                config[row.config_key] = row.config_value;
            });
            return config;
        } catch (error) {
            logger.error('ProjectConfig getByProjectId hatası:', error);
            throw error;
        }
    }

    static async set(projectId, configKey, configValue) {
        try {
            await pool.execute(
                'INSERT INTO project_configs (project_id, config_key, config_value) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE config_value = VALUES(config_value), updated_at = CURRENT_TIMESTAMP',
                [projectId, configKey, configValue]
            );
            return true;
        } catch (error) {
            logger.error('ProjectConfig set hatası:', error);
            throw error;
        }
    }

    static async get(projectId, configKey) {
        try {
            const [rows] = await pool.execute(
                'SELECT config_value FROM project_configs WHERE project_id = ? AND config_key = ?',
                [projectId, configKey]
            );
            return rows[0]?.config_value || null;
        } catch (error) {
            logger.error('ProjectConfig get hatası:', error);
            throw error;
        }
    }

    static async delete(projectId, configKey) {
        try {
            await pool.execute(
                'DELETE FROM project_configs WHERE project_id = ? AND config_key = ?',
                [projectId, configKey]
            );
            return true;
        } catch (error) {
            logger.error('ProjectConfig delete hatası:', error);
            throw error;
        }
    }
}

module.exports = ProjectConfig;
