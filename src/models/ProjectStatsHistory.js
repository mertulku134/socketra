const { pool } = require('../config/mysql');
const logger = require('../config/logger');

class ProjectStatsHistory {
    static async createSnapshot(projectId, connectedClients, totalMessages, periodType) {
        try {
            const [result] = await pool.execute(
                `INSERT INTO project_statistics_history 
                (project_id, connected_clients, total_messages, snapshot_time, period_type) 
                VALUES (?, ?, ?, NOW(), ?)`,
                [projectId, connectedClients, totalMessages, periodType]
            );
            return result.insertId;
        } catch (error) {
            logger.error(`ProjectStatsHistory.createSnapshot error:`, error);
            throw error;
        }
    }

    static async getHistory(projectId, periodType, hoursBack) {
        try {
            const [rows] = await pool.execute(
                `SELECT 
                    connected_clients,
                    total_messages,
                    snapshot_time
                FROM project_statistics_history
                WHERE project_id = ? 
                    AND period_type = ?
                    AND snapshot_time >= DATE_SUB(NOW(), INTERVAL ? HOUR)
                ORDER BY snapshot_time ASC`,
                [projectId, periodType, hoursBack]
            );
            return rows;
        } catch (error) {
            logger.error(`ProjectStatsHistory.getHistory error:`, error);
            throw error;
        }
    }

    static async cleanup() {
        try {
            // 5 dakikalık kayıtları 2 saat sonra sil
            await pool.execute(
                `DELETE FROM project_statistics_history 
                WHERE period_type = '5min' 
                AND snapshot_time < DATE_SUB(NOW(), INTERVAL 2 HOUR)`
            );

            // Saatlik kayıtları 48 saat sonra sil
            await pool.execute(
                `DELETE FROM project_statistics_history 
                WHERE period_type = 'hourly' 
                AND snapshot_time < DATE_SUB(NOW(), INTERVAL 48 HOUR)`
            );

            // Günlük kayıtları 30 gün sonra sil
            await pool.execute(
                `DELETE FROM project_statistics_history 
                WHERE period_type = 'daily' 
                AND snapshot_time < DATE_SUB(NOW(), INTERVAL 30 DAY)`
            );

            logger.info('[Cleanup] Eski istatistik kayıtları temizlendi');
        } catch (error) {
            logger.error(`ProjectStatsHistory.cleanup error:`, error);
        }
    }

    static async getLatestSnapshot(projectId, periodType) {
        try {
            const [rows] = await pool.execute(
                `SELECT * FROM project_statistics_history
                WHERE project_id = ? AND period_type = ?
                ORDER BY snapshot_time DESC
                LIMIT 1`,
                [projectId, periodType]
            );
            return rows[0] || null;
        } catch (error) {
            logger.error(`ProjectStatsHistory.getLatestSnapshot error:`, error);
            throw error;
        }
    }
}

module.exports = ProjectStatsHistory;
