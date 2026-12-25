const { pool } = require('../config/mysql');
const logger = require('../config/logger');

class Project {
    static async findByAppKey(appKey) {
        try {
            const [rows] = await pool.execute(
                'SELECT id, user_id, name, app_key, status, created_at, updated_at FROM projects WHERE BINARY app_key = ? AND status = ?',
                [appKey, 'active']
            );
            return rows[0] || null;
        } catch (error) {
            logger.error('Project findByAppKey hatası:', error);
            throw error;
        }
    }

    static async findById(projectId, includeInactive = false) {
        try {
            let query = 'SELECT id, user_id, name, app_key, status, created_at, updated_at FROM projects WHERE id = ?';
            let params = [projectId];
            
            if (!includeInactive) {
                query += ' AND status = ?';
                params.push('active');
            }
            
            const [rows] = await pool.execute(query, params);
            return rows[0] || null;
        } catch (error) {
            logger.error('Project findById hatası:', error);
            throw error;
        }
    }

    static async create(userId, name, appKey) {
        try {
            const [result] = await pool.execute(
                'INSERT INTO projects (user_id, name, app_key) VALUES (?, ?, ?)',
                [userId, name, appKey]
            );
            return result.insertId;
        } catch (error) {
            logger.error('Project create hatası:', error);
            throw error;
        }
    }

    static async updateStatus(projectId, status) {
        try {
            await pool.execute(
                'UPDATE projects SET status = ? WHERE id = ?',
                [status, projectId]
            );
            return true;
        } catch (error) {
            logger.error('Project updateStatus hatası:', error);
            throw error;
        }
    }

    static async findAll(activeOnly = true) {
        try {
            let query = 'SELECT id, user_id, name, app_key, status, created_at, updated_at FROM projects';
            const params = [];
            if (activeOnly) {
                query += ' WHERE status = ?';
                params.push('active');
            }
            const [rows] = await pool.execute(query, params);
            return rows;
        } catch (error) {
            logger.error('Project findAll hatası:', error);
            throw error;
        }
    }

    static async listAllWithOwner() {
        try {
            const [rows] = await pool.execute(
                `SELECT p.id, p.name, p.status, p.created_at,
                        u.id AS owner_id, u.name AS owner_name, u.email AS owner_email,
                        COALESCE(s.connected_clients, 0) AS connected_clients,
                        COALESCE(s.total_messages, 0) AS total_messages
                 FROM projects p
                 JOIN users u ON u.id = p.user_id
                 LEFT JOIN project_statistics s ON s.project_id = p.id
                 ORDER BY p.created_at DESC`
            );
            return rows;
        } catch (error) {
            logger.error('Project listAllWithOwner hatası:', error);
            throw error;
        }
    }

    static async getUserProjects(userId) {
        try {
            const [rows] = await pool.execute(
                'SELECT id, user_id, name, status, created_at, updated_at FROM projects WHERE user_id = ? ORDER BY created_at DESC',
                [userId]
            );
            return rows;
        } catch (error) {
            logger.error('Project getUserProjects hatası:', error);
            throw error;
        }
    }
}

module.exports = Project;
