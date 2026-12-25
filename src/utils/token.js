const crypto = require('crypto');

const TOKEN_SECRET = process.env.TOKEN_SECRET;

function generateToken(userId) {
    const payload = {
        userId: userId,
        timestamp: Date.now()
    };
    const payloadString = JSON.stringify(payload);
    const signature = crypto.createHmac('sha256', TOKEN_SECRET)
        .update(payloadString)
        .digest('hex');
    const token = Buffer.from(payloadString).toString('base64') + '.' + signature;
    return token;
}

function verifyToken(token) {
    try {
        const parts = token.split('.');
        if (parts.length !== 2) {
            return null;
        }
        const payloadString = Buffer.from(parts[0], 'base64').toString('utf-8');
        const payload = JSON.parse(payloadString);
        const signature = crypto.createHmac('sha256', TOKEN_SECRET)
            .update(payloadString)
            .digest('hex');
        if (signature !== parts[1]) {
            return null;
        }
        const maxAge = 24 * 60 * 60 * 1000;
        if (Date.now() - payload.timestamp > maxAge) {
            return null;
        }
        return payload.userId;
    } catch (error) {
        return null;
    }
}

// İmzası geçerli token'ın payload'ını döndürür (yaş kontrolü yapmadan).
// Logout gibi işlemlerde token'ın issued-at zamanına erişmek için kullanılır.
function getTokenPayload(token) {
    try {
        const parts = token.split('.');
        if (parts.length !== 2) {
            return null;
        }
        const payloadString = Buffer.from(parts[0], 'base64').toString('utf-8');
        const signature = crypto.createHmac('sha256', TOKEN_SECRET)
            .update(payloadString)
            .digest('hex');
        if (signature !== parts[1]) {
            return null;
        }
        return JSON.parse(payloadString);
    } catch (error) {
        return null;
    }
}

module.exports = { generateToken, verifyToken, getTokenPayload };
