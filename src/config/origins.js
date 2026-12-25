const logger = require('./logger');
const { parseOrigin } = require('./runtime');

const DEFAULT_ORIGINS = [
    parseOrigin(process.env.APP_URL || 'http://localhost:' + (process.env.PORT || 3000))
];

let cachedDbOrigins = [];

// CORS_ORIGIN='*' verildiyse tüm origin'lere izin ver (yalnızca development).
const allowAllInDev = () => {
    const raw = process.env.CORS_ORIGIN || '';
    return raw.split(',').map(o => o.trim()).includes('*')
        && process.env.NODE_ENV !== 'production';
};

const getEnvOrigins = () => (process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(o => o.trim()).filter(o => o && o !== '*')
    : []);

const getFixedOrigins = () => [...new Set([...DEFAULT_ORIGINS, ...getEnvOrigins()])];
const getAllowedOrigins = () => [...new Set([...getFixedOrigins(), ...cachedDbOrigins])];

const isOriginAllowed = (origin) => {
    if (!origin) return true; // aynı-origin / server-to-server istekleri
    if (allowAllInDev()) return true;
    return getAllowedOrigins().includes(origin);
};

// settings tablosundaki listeyi önbelleğe yükler. Settings modelini burada
// lazy require ediyoruz ki config katmanı model katmanına sabit bağımlı olmasın.
const refreshOrigins = async () => {
    try {
        const Settings = require('../models/Settings');
        cachedDbOrigins = await Settings.getCorsOrigins();
        return cachedDbOrigins;
    } catch (error) {
        logger.error('refreshOrigins hatası:', error.message);
        return cachedDbOrigins;
    }
};

const getCachedDbOrigins = () => [...cachedDbOrigins];

module.exports = {
    getFixedOrigins,
    getAllowedOrigins,
    isOriginAllowed,
    allowAllInDev,
    refreshOrigins,
    getCachedDbOrigins,
};
