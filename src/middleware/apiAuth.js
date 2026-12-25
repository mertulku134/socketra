const User = require('../models/User');
const logger = require('../config/logger');
const { verifyToken } = require('../utils/token');
const { isTokenRevoked } = require('../utils/tokenBlacklist');

const apiAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Yetkilendirme gerekli' });
        }

        const token = authHeader.substring(7);
        const userId = verifyToken(token);

        if (!userId) {
            return res.status(401).json({ error: 'Geçersiz veya süresi dolmuş token' });
        }

        if (await isTokenRevoked(token)) {
            return res.status(401).json({ error: 'Oturum sonlandırılmış. Lütfen tekrar giriş yapın.' });
        }

        req.token = token;
        const user = await User.findById(userId);
        if (!user) {
            return res.status(401).json({ error: 'Kullanıcı bulunamadı' });
        }

        req.user = user;
        next();
    } catch (error) {
        logger.error('API Auth hatası:', error);
        res.status(500).json({ error: 'Sunucu hatası' });
    }
};

module.exports = apiAuth;
