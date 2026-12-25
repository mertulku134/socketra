const { allowedEndpoint } = require('../config/runtime');
const axios = require('axios');
const ProjectConfig = require('../models/ProjectConfig');
const logger = require('../config/logger');

/**
 * Özel kanal (private/presence) aboneliğini, projenin kendi backend'ine
 * doğrulatır. Pusher private-channel mantığıyla aynıdır:
 *   POST <auth_endpoint>  { socket_id, channel_name }  + Authorization: Bearer <token>
 *   200  -> izin var
 *   diğer/hata -> reddet
 *
 * auth_endpoint, projenin ProjectConfig kayıtlarından okunur. Böylece her
 * proje kendi kullanıcı yetkisini kendi API'sinde belirler; Socketra sadece
 * "bu kullanıcı bu odaya girebilir mi?" sorusunu sorar.
 */

const PUBLIC_PREFIXES = ['public-'];
const PRIVATE_PREFIXES = ['private-', 'presence-'];

const isPublicChannel = (channel) => PUBLIC_PREFIXES.some((p) => channel.startsWith(p));
const isPrivateChannel = (channel) => PRIVATE_PREFIXES.some((p) => channel.startsWith(p));

/**
 * @returns {Promise<{ok: boolean, reason?: string}>}
 */
const authorizeChannel = async ({ project, channel, token, socketId, trusted }) => {
    // Geçerli kanal adı
    if (typeof channel !== 'string' || channel.length < 3 || channel.length > 200) {
        return { ok: false, reason: 'invalid_channel' };
    }

    // Backend/app_key ile bağlanan güvenilir istemciler her kanala girebilir.
    if (trusted) {
        return { ok: true };
    }

    // Public kanallar yetki gerektirmez.
    if (isPublicChannel(channel)) {
        return { ok: true };
    }

    // Özel kanal değilse (ve public de değilse) reddet — belirsiz adları kabul etme.
    if (!isPrivateChannel(channel)) {
        return { ok: false, reason: 'channel_requires_prefix' };
    }

    // Özel kanal: token zorunlu.
    if (!token || typeof token !== 'string') {
        return { ok: false, reason: 'token_required' };
    }

    const config = await ProjectConfig.getByProjectId(project.id);
    const authEndpoint = config.auth_endpoint;

    if (!authEndpoint) {
        logger.warn(`[ChannelAuth] Proje ${project.id} için auth_endpoint tanımlı değil; özel kanal reddedildi.`);
        return { ok: false, reason: 'auth_endpoint_not_configured' };
    }

    if (!allowedEndpoint(authEndpoint)) return { ok: false, reason: 'auth_origin_not_allowed' };
    const timeout = Math.min(15000, Math.max(500, Number(process.env.AUTH_TIMEOUT) || 5000));

    try {
        const response = await axios.post(
            authEndpoint,
            { socket_id: socketId, channel_name: channel },
            {
                headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
                timeout,
                maxRedirects: 0,
                maxContentLength: 65536,
                validateStatus: (s) => s < 500,
            }
        );

        if (response.status === 200) {
            return { ok: true, authData: response.data };
        }
        logger.warn(`[ChannelAuth] Yetki reddedildi - Project ${project.id}, Channel ${channel}, Status ${response.status}`);
        return { ok: false, reason: 'unauthorized' };
    } catch (error) {
        logger.error(`[ChannelAuth] Auth endpoint hatası - Project ${project.id}: ${error.message}`);
        return { ok: false, reason: 'auth_endpoint_error' };
    }
};

module.exports = { authorizeChannel, isPublicChannel, isPrivateChannel };
