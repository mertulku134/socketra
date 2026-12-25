const logger = require('../config/logger');

const handleError = (error, res, defaultMessage = 'Bir hata oluştu. Lütfen daha sonra tekrar deneyin.') => {
    const errorInfo = {
        message: error.message,
        code: error.code,
        errno: error.errno,
        sqlState: error.sqlState,
        sqlMessage: error.sqlMessage,
        stack: error.stack
    };

    logger.error('API Hatası Detayları:', JSON.stringify(errorInfo, null, 2));

    if (error.code === 'ER_ACCESS_DENIED_ERROR' || 
        error.code === 'ECONNREFUSED' || 
        error.code === 'PROTOCOL_CONNECTION_LOST' ||
        error.code === 'ETIMEDOUT') {
        return res.status(500).json({ 
            error: 'Veritabanı bağlantı hatası. Lütfen daha sonra tekrar deneyin.' 
        });
    }

    if (error.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({ 
            error: 'Bu kayıt zaten mevcut.' 
        });
    }

    if (error.code === 'ER_NO_SUCH_TABLE' || error.code === 'ER_BAD_FIELD_ERROR') {
        logger.error('Veritabanı şema hatası! Tablo veya kolon eksik olabilir.');
        return res.status(500).json({ 
            error: 'Veritabanı yapılandırma hatası. Lütfen yöneticiye bildirin.' 
        });
    }

    if (error.message && (
        error.message.includes('zaten kullanılıyor') || 
        error.message.includes('bulunamadı') ||
        error.message.includes('zorunludur')
    )) {
        return res.status(400).json({ error: error.message });
    }

    return res.status(500).json({ error: defaultMessage });
};

module.exports = { handleError };
