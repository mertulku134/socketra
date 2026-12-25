function parseOrigin(value) {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Expected an HTTP(S) origin without credentials, path, query or fragment.');
    }
    return url.origin;
}

function validateRuntime(env) {
    if (!env.TOKEN_SECRET || env.TOKEN_SECRET.length < 32 || /^change-me/i.test(env.TOKEN_SECRET)) {
        throw new Error('Set a random TOKEN_SECRET (32+ characters). Run node scripts/setup.js for a new installation.');
    }
    const port = Number(env.PORT || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
    if (!/^[0-9]$/.test(env.TRUST_PROXY || '0')) throw new Error('TRUST_PROXY must be a hop count (0-9)');
    const origin = parseOrigin(env.APP_URL || 'http://localhost:' + port);
    for (const allowed of (env.AUTH_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)) parseOrigin(allowed);
    return { port, origin };
}

function allowedEndpoint(value, origins = process.env.AUTH_ORIGINS || '') {
    try {
        const url = new URL(value);
        return !url.username && !url.password && !url.hash &&
            origins.split(',').map(s => s.trim()).filter(Boolean).some(entry => parseOrigin(entry) === url.origin);
    } catch {
        return false;
    }
}

module.exports = { parseOrigin, validateRuntime, allowedEndpoint };
