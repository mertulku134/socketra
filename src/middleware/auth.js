const Project = require('../models/Project');
const ProjectStats = require('../models/ProjectStats');
const logger = require('../config/logger');
const { authorizeChannel } = require('../services/channelAuth');

const ack = (fn, payload) => { if (typeof fn === 'function') fn(payload); };

/**
 * Bir proje bağlantısı için olay dinleyicilerini kurar.
 *
 * İzolasyon modeli:
 *  - Bağlanmak tek başına hiçbir veriye erişim vermez.
 *  - İstemci veri almak için bir kanala (odaya) `subscribe` olmalıdır.
 *  - Özel kanallar (private-/presence-) projenin kendi backend'inde yetkilendirilir.
 *  - Mesajlar yalnızca ilgili kanala yayılır; namespace geneline değil.
 */
const setupProjectSocket = (socket, project) => {
    const io = socket.nsp.server;
    const monitorNamespace = io.of(`/monitor-${project.id}`);
    const nsp = socket.nsp;

    const clientInfo = {
        socketId: socket.id,
        projectId: project.id,
        projectName: project.name,
        trusted: socket.data.trusted === true,
        ip: socket.handshake.address,
        userAgent: socket.handshake.headers['user-agent'],
        connectedAt: new Date().toISOString(),
        namespace: nsp.name,
    };

    ProjectStats.incrementConnectedClients(project.id)
        .then(() => monitorNamespace.emit('client-connected', clientInfo))
        .catch((error) => logger.error(`[Setup] İstatistik güncelleme hatası: ${error.message}`));

    // --- Kanal aboneliği (yetkilendirmeli) ---------------------------------
    socket.on('subscribe', async (payload, cb) => {
        const channel = payload && payload.channel;
        if (typeof channel !== 'string') {
            return ack(cb, { ok: false, error: 'invalid_channel' });
        }

        const result = await authorizeChannel({
            project,
            channel,
            token: socket.data.token,
            socketId: socket.id,
            trusted: socket.data.trusted === true,
        }).catch(() => ({ ok: false, reason: 'auth_endpoint_error' }));

        if (!result.ok) {
            logger.warn(`[Subscribe] Reddedildi - Socket ${socket.id}, Channel ${channel}, Sebep: ${result.reason}`);
            return ack(cb, { ok: false, error: result.reason });
        }

        socket.join(channel);
        logger.info(`[Subscribe] ✅ Socket ${socket.id} kanala katıldı: ${channel} (Project ${project.id})`);
        monitorNamespace.emit('client-subscribed', { socketId: socket.id, channel, timestamp: new Date().toISOString() });
        ack(cb, { ok: true, channel });
    });

    socket.on('unsubscribe', (payload, cb) => {
        const channel = payload && payload.channel;
        if (typeof channel === 'string' && channel !== socket.id && socket.rooms.has(channel)) {
            socket.leave(channel);
            monitorNamespace.emit('client-unsubscribed', { socketId: socket.id, channel, timestamp: new Date().toISOString() });
        }
        ack(cb, { ok: true, channel });
    });

    // --- İstemci mesajı (yalnızca abone olunan kanala yayılır) -------------
    const handleClientMessage = async (eventName, payload, cb) => {
        const channel = payload && payload.channel;
        if (typeof channel !== 'string') {
            return ack(cb, { ok: false, error: 'channel_required' });
        }
        if (channel === socket.id || !socket.rooms.has(channel)) {
            logger.warn(`[Message] Abone olunmayan kanala gönderim engellendi - Socket ${socket.id}, Channel ${channel}`);
            return ack(cb, { ok: false, error: 'not_subscribed' });
        }

        try {
            await ProjectStats.incrementTotalMessages(project.id);
        } catch (error) {
            logger.error(`[Message] İstatistik hatası: ${error.message}`);
        }

        const envelope = {
            socketId: socket.id,
            projectId: project.id,
            channel,
            data: payload.data !== undefined ? payload.data : payload,
            timestamp: new Date().toISOString(),
        };

        // Sadece ilgili odadaki istemcilere (gönderen dahil).
        nsp.to(channel).emit('message-received', envelope);
        monitorNamespace.emit('client-message', { ...envelope, eventName });
        ack(cb, { ok: true });
    };

    socket.on('message', (payload, cb) => handleClientMessage('message', payload, cb));
    socket.on('client-chat', (payload, cb) => handleClientMessage('client-chat', payload, cb));

    // --- İzleme / yardımcı olaylar ----------------------------------------
    socket.on('ping', (cb) => ack(cb, 'pong'));

    socket.on('error', (error) => logger.error(`[Error] Socket hatası (${socket.id}):`, error));

    socket.on('disconnect', async (reason) => {
        try {
            await ProjectStats.decrementConnectedClients(project.id);
            monitorNamespace.emit('client-disconnected', {
                socketId: socket.id,
                projectId: project.id,
                projectName: project.name,
                reason,
                disconnectedAt: new Date().toISOString(),
                connectedAt: clientInfo.connectedAt,
            });
        } catch (error) {
            logger.error(`[Disconnect] İstatistik güncelleme hatası: ${error.message}`);
        }
    });
};

/**
 * /project-{id} namespace bağlantı doğrulaması.
 *  - app_key ile: güvenilir (backend) bağlantı; her kanala erişebilir.
 *  - token ile (app_key yok): tarayıcı/istemci bağlantısı; kanal erişimi
 *    subscribe anında projenin auth endpoint'inde doğrulanır. Böylece
 *    gizli app_key'i tarayıcıya gömmek gerekmez.
 */
const socketAuth = async (socket, next) => {
    const { app_key, token } = socket.handshake.auth || {};
    const namespace = socket.nsp.name;
    const projectId = parseInt(namespace.replace('/project-', ''), 10);

    if (!Number.isInteger(projectId) || projectId <= 0) {
        return next(new Error('Invalid namespace'));
    }
    if (app_key !== undefined && typeof app_key !== 'string') {
        return next(new Error('Invalid app_key type'));
    }
    if (token !== undefined && typeof token !== 'string') {
        return next(new Error('Invalid token type'));
    }

    try {
        // 1) app_key yolu — güvenilir bağlantı
        if (app_key) {
            if (app_key.length > 128 || app_key.length < 10) {
                return next(new Error('Invalid app_key length'));
            }
            const project = await Project.findByAppKey(app_key);
            if (!project) return next(new Error('Invalid app_key'));
            if (project.status !== 'active') return next(new Error('Project is not active'));
            if (project.id !== projectId) return next(new Error('Invalid namespace'));

            socket.data.project = { id: project.id, name: project.name, user_id: project.user_id };
            socket.data.trusted = true;
            setupProjectSocket(socket, project);
            logger.info(`[SocketAuth] ✅ Güvenilir bağlantı (app_key) - Project ${project.id}`);
            return next();
        }

        // 2) token yolu — istemci bağlantısı (erişim subscribe'da yetkilendirilir)
        if (token) {
            if (token.length > 4096 || token.length < 8) {
                return next(new Error('Invalid token length'));
            }
            const project = await Project.findById(projectId);
            if (!project) return next(new Error('Project not found'));
            if (project.status !== 'active') return next(new Error('Project is not active'));

            socket.data.project = { id: project.id, name: project.name, user_id: project.user_id };
            socket.data.trusted = false;
            socket.data.token = token;
            setupProjectSocket(socket, project);
            logger.info(`[SocketAuth] ✅ İstemci bağlantısı (token) - Project ${project.id}`);
            return next();
        }

        return next(new Error('app_key or token required'));
    } catch (error) {
        logger.error(`[SocketAuth] Auth hatası: ${error.message}`, error);
        return next(new Error('Authentication failed'));
    }
};

module.exports = socketAuth;
