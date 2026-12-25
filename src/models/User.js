const { pool } = require('../config/mysql');
const bcrypt = require('bcrypt');
const logger = require('../config/logger');

class User {
    static async findByEmail(email) {
        try {
            const [rows] = await pool.execute(
                'SELECT id, email, name, password, is_admin, created_at, updated_at FROM users WHERE email = ?',
                [email]
            );
            return rows[0] || null;
        } catch (error) {
            logger.error('User findByEmail hatası:', error);
            throw error;
        }
    }

    static async findById(userId) {
        try {
            const [rows] = await pool.execute(
                'SELECT id, email, name, is_admin, created_at FROM users WHERE id = ?',
                [userId]
            );
            return rows[0] || null;
        } catch (error) {
            logger.error('User findById hatası:', error);
            throw error;
        }
    }

    static async listAll() {
        try {
            const [rows] = await pool.execute(
                `SELECT u.id, u.name, u.email, u.is_admin, u.created_at,
                        COUNT(p.id) AS project_count
                 FROM users u
                 LEFT JOIN projects p ON p.user_id = u.id
                 GROUP BY u.id
                 ORDER BY u.created_at DESC`
            );
            return rows;
        } catch (error) {
            logger.error('User listAll hatası:', error);
            throw error;
        }
    }

    static async create(name, email, password, isAdmin = false) {
        try {
            const hashedPassword = await bcrypt.hash(password, 10);
            const [result] = await pool.execute(
                'INSERT INTO users (name, email, password, is_admin) VALUES (?, ?, ?, ?)',
                [name, email, hashedPassword, Number(isAdmin)]
            );
            return result.insertId;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                throw new Error('Bu e-posta adresi zaten kullanılıyor');
            }
            logger.error('User create hatası:', error);
            throw error;
        }
    }

    static async verifyPassword(password, hashedPassword) {
        try {
            return await bcrypt.compare(password, hashedPassword);
        } catch (error) {
            logger.error('Password verify hatası:', error);
            return false;
        }
    }
}

module.exports = User;
