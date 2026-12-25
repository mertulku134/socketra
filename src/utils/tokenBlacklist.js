const crypto = require('crypto');
const { pubClient } = require('../config/redis');
const logger = require('../config/logger');

const TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const PREFIX = 'revoked:';

const keyFor = (token) => PREFIX + crypto.createHash('sha256').update(token).digest('hex');

// Token'ı, kalan geçerlilik süresi kadar Redis'te blacklist'e ekler.
// issuedAt: token payload'ındaki timestamp (ms). Bilinmiyorsa tam süre kullanılır.
const revokeToken = async (token, issuedAt) => {
    try {
        const elapsed = issuedAt ? Date.now() - issuedAt : 0;
        const remainingMs = Math.max(TOKEN_MAX_AGE_MS - elapsed, 1000);
        const ttlSeconds = Math.ceil(remainingMs / 1000);
        await pubClient.set(keyFor(token), '1', 'EX', ttlSeconds);
        return true;
    } catch (error) {
        logger.error('revokeToken hatası:', error);
        return false;
    }
};

const isTokenRevoked = async (token) => {
    try {
        const exists = await pubClient.exists(keyFor(token));
        return exists === 1;
    } catch (error) {
        logger.error('isTokenRevoked hatası:', error);
        // Redis erişilemiyorsa güvenli tarafta kal: token'ı geçerli kabul etme.
        return true;
    }
};

module.exports = { revokeToken, isTokenRevoked };
