const mysql = require('mysql2/promise');
const logger = require('./logger');

const mysqlConfig = {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: process.env.MYSQL_PORT || 3306,
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'socketra',
    timezone: 'local',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0
};

const pool = mysql.createPool(mysqlConfig);

pool.on('connection', (connection) => {
    logger.info('MySQL yeni bağlantı kuruldu:', connection.threadId);
});

pool.on('error', (err) => {
    logger.error('MySQL pool hatası:', err);
    if (err.code === 'PROTOCOL_CONNECTION_LOST') {
        logger.warn('MySQL bağlantısı kaybedildi, yeniden bağlanılıyor...');
    }
});

const testConnection = async () => {
    try {
        await pool.query('SELECT 1');
        return true;
    } catch (error) {
        logger.error('MySQL bağlantı testi başarısız:', error);
        return false;
    }
};

process.on('SIGINT', async () => {
    logger.info('MySQL pool kapatılıyor...');
    await pool.end();
    process.exit(0);
});

module.exports = { pool, mysqlConfig, testConnection };
