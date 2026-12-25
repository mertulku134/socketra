const { pool } = require('../config/mysql');
const logger = require('../config/logger');

class ProjectStats {
    static async getByProjectId(projectId) {
        try {
            const [rows] = await pool.execute(
                'SELECT id, project_id, connected_clients, total_messages, last_message_at, updated_at FROM project_statistics WHERE project_id = ?',
                [projectId]
            );
            if (rows.length === 0) {
                await this.initialize(projectId);
                return await this.getByProjectId(projectId);
            }
            return rows[0];
        } catch (error) {
            logger.error('ProjectStats getByProjectId hatası:', error);
            throw error;
        }
    }

    static async initialize(projectId) {
        try {
            await pool.execute(
                'INSERT INTO project_statistics (project_id) VALUES (?)',
                [projectId]
            );
            return true;
        } catch (error) {
            if (error.code !== 'ER_DUP_ENTRY') {
                logger.error('ProjectStats initialize hatası:', error);
                throw error;
            }
        }
    }

    static async incrementConnectedClients(projectId, increment = 1) {
        try {
            await pool.execute(
                'INSERT INTO project_statistics (project_id, connected_clients) VALUES (?, ?) ON DUPLICATE KEY UPDATE connected_clients = connected_clients + ?',
                [projectId, increment, increment]
            );
            return true;
        } catch (error) {
            logger.error('ProjectStats incrementConnectedClients hatası:', error);
            throw error;
        }
    }

    static async decrementConnectedClients(projectId, decrement = 1) {
        try {
            await pool.execute(
                'UPDATE project_statistics SET connected_clients = GREATEST(0, connected_clients - ?), updated_at = CURRENT_TIMESTAMP WHERE project_id = ?',
                [decrement, projectId]
            );
            return true;
        } catch (error) {
            logger.error('ProjectStats decrementConnectedClients hatası:', error);
            throw error;
        }
    }

    static async incrementTotalMessages(projectId, increment = 1) {
        try {
            await pool.execute(
                'INSERT INTO project_statistics (project_id, total_messages, last_message_at) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE total_messages = total_messages + ?, last_message_at = NOW()',
                [projectId, increment, increment]
            );
            return true;
        } catch (error) {
            logger.error('ProjectStats incrementTotalMessages hatası:', error);
            throw error;
        }
    }

    static async reset(projectId) {
        try {
            await pool.execute(
                'UPDATE project_statistics SET connected_clients = 0, total_messages = 0, last_message_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE project_id = ?',
                [projectId]
            );
            return true;
        } catch (error) {
            logger.error('ProjectStats reset hatası:', error);
            throw error;
        }
    }
}

module.exports = ProjectStats;
