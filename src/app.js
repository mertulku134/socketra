const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const { pubClient, subClient } = require('./config/redis');
const ProjectStats = require('./models/ProjectStats');
const { isTokenRevoked } = require('./utils/tokenBlacklist');
const socketAuth = require('./middleware/auth');
const logger = require('./config/logger');
const { isOriginAllowed } = require('./config/origins');

const initServer = (server) => {
    const io = new Server(server, {
        cors: {
            origin: (origin, callback) => {
                if (isOriginAllowed(origin)) {
                    callback(null, true);
                } else {
                    logger.warn(`Socket.IO CORS: İzin verilmeyen origin: ${origin}`);
                    callback(new Error('CORS policy tarafından izin verilmedi'));
                }
            },
            methods: ["GET", "POST"],
            credentials: true
        },
        pingTimeout: 60000,
        pingInterval: 25000,
        maxHttpBufferSize: 1e6,
        transports: ['websocket', 'polling'],
        allowEIO3: false
    });

    try {
        io.adapter(createAdapter(pubClient, subClient));
        logger.info('Redis adapter başarıyla bağlandı');
    } catch (error) {
        logger.error('Redis adapter bağlantı hatası:', error);
        throw error;
    }

    io.of(/^\/project-\d+$/).use(socketAuth);

    // Monitor namespace - Sadece proje sahipleri için
    io.of(/^\/monitor-\d+$/).use(async (socket, next) => {
        const { token } = socket.handshake.auth;
        const namespace = socket.nsp.name;
        const projectId = parseInt(namespace.replace('/monitor-', ''));

        logger.info(`[Monitor] Yeni monitor bağlantısı - Namespace: ${namespace}, ProjectID: ${projectId}, Has token: ${!!token}`);

        if (!token) {
            logger.warn(`[Monitor] Token eksik`);
            return next(new Error('Token required'));
        }

        try {
            const { verifyToken } = require('./utils/token');
            const Project = require('./models/Project');
            
            // Custom token sistemimizi kullan
            const userId = verifyToken(token);

            if (!userId || await isTokenRevoked(token)) {
                logger.warn(`[Monitor] Token doğrulaması başarısız`);
                return next(new Error('Invalid token'));
            }

            logger.info(`[Monitor] Token doğrulandı - UserID: ${userId}, ProjectID: ${projectId}`);

            const project = await Project.findById(projectId);
            if (!project) {
                logger.warn(`[Monitor] Proje bulunamadı - ProjectID: ${projectId}`);
                return next(new Error('Project not found'));
            }

            if (project.user_id !== userId) {
                logger.warn(`[Monitor] Yetki hatası - UserID: ${userId}, Project Owner: ${project.user_id}`);
                return next(new Error('Unauthorized'));
            }

            socket.data.project = project;
            socket.data.userId = userId;
            logger.info(`[Monitor] ✅ Monitor bağlantısı başarılı - User ${userId} - Project ${projectId} (${project.name})`);
            next();
        } catch (error) {
            logger.error(`[Monitor] Auth hatası: ${error.message}`, error);
            next(new Error('Authentication failed'));
        }
    });

    // Every process sees Redis publications. Only emit to local sockets.
    subClient.psubscribe('project_*_*');
    subClient.on('pmessage', async (pattern, topic, message) => {
        const match = /^project_([1-9]\d*)_.+$/.exec(topic);
        if (!match) return;
        try {
            const id = Number(match[1]);
            const { channel, room, event = 'message', data } = JSON.parse(message);
            const target = channel || room;
            if (typeof target !== 'string' || !target || typeof event !== 'string') return;
            io.of('/project-' + id).local.to(target).emit(event, data);
            await ProjectStats.incrementTotalMessages(id);
            io.of('/monitor-' + id).local.emit('redis-message', { channel: target, eventName: event });
        } catch (error) {
            logger.warn('Redis publication failed: ' + error.message);
        }
    });

    logger.info('Socket.IO sunucusu başlatıldı');
    return io;
};

module.exports = initServer;
