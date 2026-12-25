const { allowedEndpoint } = require('../config/runtime');
const Project = require('../models/Project');
const ProjectConfig = require('../models/ProjectConfig');
const ProjectStats = require('../models/ProjectStats');
const ProjectStatsHistory = require('../models/ProjectStatsHistory');
const { pool } = require('../config/mysql');
const crypto = require('crypto');
const logger = require('../config/logger');
const { handleError } = require('../utils/errorHandler');

const generateAppKey = () => {
    return 'sk_' + crypto.randomBytes(32).toString('hex');
};

const list = async (req, res) => {
    try {
        const userId = req.user.id;
        const projects = await Project.getUserProjects(userId);
        
        const projectsWithStats = await Promise.all(
            projects.map(async (project) => {
                const stats = await ProjectStats.getByProjectId(project.id);
                return {
                    ...project,
                    stats: {
                        connected_clients: stats?.connected_clients || 0,
                        total_messages: stats?.total_messages || 0,
                        last_message_at: stats?.last_message_at || null
                    }
                };
            })
        );

        res.status(200).json({ projects: projectsWithStats });
    } catch (error) {
        return handleError(error, res, 'Projeler yüklenirken bir hata oluştu. Lütfen daha sonra tekrar deneyin.');
    }
};

const create = async (req, res) => {
    try {
        const userId = req.user.id;
        let { name } = req.body;

        if (typeof name !== 'string') {
            return res.status(400).json({ error: 'Geçersiz veri tipi' });
        }

        if (!name || name.trim().length === 0) {
            return res.status(400).json({ error: 'Proje adı zorunludur' });
        }

        const appKey = generateAppKey();
        const projectId = await Project.create(userId, name.trim(), appKey);
        const project = await Project.findById(projectId, true);

        if (!project) {
            logger.error(`Proje oluşturuldu ama bulunamadı: ${projectId}`);
            return res.status(500).json({ error: 'Proje oluşturuldu ancak yüklenemedi' });
        }

        logger.info(`Yeni proje oluşturuldu: ${projectId} - ${name} - User: ${userId}`);

        res.status(201).json({
            message: 'Proje başarıyla oluşturuldu',
            project: {
                ...project,
                app_key: appKey
            }
        });
    } catch (error) {
        return handleError(error, res, 'Proje oluşturulurken bir hata oluştu. Lütfen daha sonra tekrar deneyin.');
    }
};

const update = async (req, res) => {
    try {
        const userId = req.user.id;
        const projectId = parseInt(req.params.id);
        const { name, status } = req.body;

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId, true);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== userId) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        if (name && name.trim().length > 0) {
            const { pool } = require('../config/mysql');
            await pool.execute(
                'UPDATE projects SET name = ? WHERE id = ?',
                [name.trim(), projectId]
            );
        }

        if (status && project.status !== 'suspended' && ['active', 'inactive'].includes(status)) {
            await Project.updateStatus(projectId, status);
        }

        const updatedProject = await Project.findById(projectId, true);
        logger.info(`Proje güncellendi: ${projectId} - User: ${userId}`);

        res.status(200).json({
            message: 'Proje başarıyla güncellendi',
            project: updatedProject
        });
    } catch (error) {
        return handleError(error, res, 'Proje güncellenirken bir hata oluştu. Lütfen daha sonra tekrar deneyin.');
    }
};

const remove = async (req, res) => {
    try {
        const userId = req.user.id;
        const projectId = parseInt(req.params.id);

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId, true);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== userId) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        const { pool } = require('../config/mysql');
        await pool.execute('DELETE FROM projects WHERE id = ?', [projectId]);

        logger.info(`Proje silindi: ${projectId} - User: ${userId}`);

        res.status(200).json({ message: 'Proje başarıyla silindi' });
    } catch (error) {
        return handleError(error, res, 'Proje silinirken bir hata oluştu. Lütfen daha sonra tekrar deneyin.');
    }
};

const regenerateKey = async (req, res) => {
    try {
        const userId = req.user.id;
        const projectId = parseInt(req.params.id);

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId, true);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== userId) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        const newAppKey = generateAppKey();
        const { pool } = require('../config/mysql');
        await pool.execute(
            'UPDATE projects SET app_key = ? WHERE id = ?',
            [newAppKey, projectId]
        );

        logger.info(`App key yenilendi: ${projectId} - User: ${userId}`);

        res.status(200).json({
            message: 'App key başarıyla yenilendi',
            app_key: newAppKey
        });
    } catch (error) {
        return handleError(error, res, 'App key yenilenirken bir hata oluştu. Lütfen daha sonra tekrar deneyin.');
    }
};

const getDetails = async (req, res) => {
    try {
        const userId = req.user.id;
        const projectId = parseInt(req.params.id);

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId, true);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== userId) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        const stats = await ProjectStats.getByProjectId(projectId);
        const config = await ProjectConfig.getByProjectId(projectId);

        const io = req.app.get('io');
        let realConnectedClients = stats?.connected_clients ?? 0;
        
        if (io) {
            try {
                const namespace = `/project-${projectId}`;
                const nsp = io.of(namespace);
                const sockets = await nsp.fetchSockets();
                realConnectedClients = sockets.length;
                
                if (stats && stats.connected_clients !== realConnectedClients) {
                    logger.warn(`[Sync] Client sayısı uyuşmuyor - Project ${projectId}: DB=${stats.connected_clients}, Gerçek=${realConnectedClients}`);
                    await pool.execute(
                        'UPDATE project_statistics SET connected_clients = ?, updated_at = CURRENT_TIMESTAMP WHERE project_id = ?',
                        [realConnectedClients, projectId]
                    );
                    logger.info(`[Sync] ✅ Client sayısı senkronize edildi - Project ${projectId}: ${realConnectedClients}`);
                }
            } catch (error) {
                logger.error(`[Sync] Socket sayısı kontrolünde hata:`, error);
            }
        }

        res.status(200).json({
            project: {
                ...project,
                stats: {
                    connected_clients: realConnectedClients,
                    total_messages: stats?.total_messages || 0,
                    last_message_at: stats?.last_message_at || null,
                    updated_at: stats?.updated_at
                },
                config: config
            }
        });
    } catch (error) {
        return handleError(error, res, 'Proje detayları yüklenirken bir hata oluştu. Lütfen daha sonra tekrar deneyin.');
    }
};

const updateConfig = async (req, res) => {
    try {
        const userId = req.user.id;
        const projectId = parseInt(req.params.id);
        const { config_key, config_value } = req.body;

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId, true);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== userId) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        if (config_key !== 'auth_endpoint' || typeof config_value !== 'string') {
            return res.status(400).json({ error: 'Geçersiz yetkilendirme ayarı.' });
        }
        if (config_value && !allowedEndpoint(config_value)) {
            return res.status(400).json({ error: 'Sunucu yöneticisi bu adresin kaynağını AUTH_ORIGINS listesine eklemeli.' });
        }

        await ProjectConfig.set(projectId, config_key, config_value || '');

        logger.info(`Proje config güncellendi: ${projectId} - ${config_key} - User: ${userId}`);

        res.status(200).json({
            message: 'Config başarıyla güncellendi'
        });
    } catch (error) {
        return handleError(error, res, 'Config güncellenirken bir hata oluştu. Lütfen daha sonra tekrar deneyin.');
    }
};

const getConnectedClients = async (req, res) => {
    try {
        const userId = req.user.id;
        const projectId = parseInt(req.params.id);

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== userId) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        const io = req.app.get('io');
        if (!io) {
            return res.status(500).json({ error: 'Socket.IO instance bulunamadı' });
        }

        const namespace = `/project-${projectId}`;
        const nsp = io.of(namespace);
        
        const sockets = await nsp.fetchSockets();
        
        const clients = sockets.map(socket => ({
            socketId: socket.id,
            connectedAt: socket.handshake.time || new Date().toISOString(),
            channels: [...socket.rooms].filter(room => room !== socket.id)
        }));

        res.status(200).json({
            project_id: projectId,
            project_name: project.name,
            total_clients: clients.length,
            clients: clients
        });
    } catch (error) {
        logger.error('getConnectedClients hatası:', error);
        return handleError(error, res, 'Bağlı client listesi alınırken bir hata oluştu');
    }
};

const getMessageStats = async (req, res) => {
    try {
        const userId = req.user.id;
        const projectId = parseInt(req.params.id);

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== userId) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        const stats = await ProjectStats.getByProjectId(projectId);

        res.status(200).json({
            project_id: projectId,
            project_name: project.name,
            total_messages: stats?.total_messages || 0,
            connected_clients: stats?.connected_clients || 0,
            last_message_at: stats?.last_message_at || null,
            updated_at: stats?.updated_at || null
        });
    } catch (error) {
        logger.error('getMessageStats hatası:', error);
        return handleError(error, res, 'Mesaj istatistikleri alınırken bir hata oluştu');
    }
};

const getChartStats = async (req, res) => {
    try {
        const userId = req.user.id;
        const projectId = parseInt(req.params.id);
        const period = req.params.period; // 1h, 24h, 7d

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        if (!['1h', '24h', '7d'].includes(period)) {
            return res.status(400).json({ error: 'Geçersiz periyot' });
        }

        const project = await Project.findById(projectId);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== userId) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        // Gerçek zamanlı mevcut bağlantı sayısını al
        const io = req.app.get('io');
        let currentConnections = 0;
        
        if (io) {
            try {
                const namespace = `/project-${projectId}`;
                const nsp = io.of(namespace);
                const sockets = await nsp.fetchSockets();
                currentConnections = sockets.length;
            } catch (error) {
                logger.error(`Socket sayısı alınırken hata:`, error);
            }
        }

        const stats = await ProjectStats.getByProjectId(projectId);
        const totalMessages = stats?.total_messages || 0;

        // Gerçek history datasını al
        let historyData, periodType, hoursBack;
        
        if (period === '1h') {
            periodType = '5min';
            hoursBack = 1;
        } else if (period === '24h') {
            periodType = 'hourly';
            hoursBack = 24;
        } else { // 7d
            periodType = 'daily';
            hoursBack = 24 * 7;
        }

        const history = await ProjectStatsHistory.getHistory(projectId, periodType, hoursBack);
        
        let intervals = [];
        
        if (history && history.length > 0) {
            // Gerçek veri var
            intervals = history.map(row => ({
                label: new Date(row.snapshot_time).toISOString(),
                connections: row.connected_clients,
                messages: row.total_messages
            }));
        } else {
            // Henüz history yok, sadece mevcut değeri göster
            intervals = [{
                label: new Date().toISOString(),
                connections: currentConnections,
                messages: totalMessages
            }];
        }

        if (history.length) {
            intervals.push({ label: 'Şimdi', connections: currentConnections, messages: totalMessages });
        }

        // İstatistikleri hesapla
        const connectionValues = intervals.map(i => i.connections);
        const peak = Math.max(...connectionValues);
        const average = Math.round(connectionValues.reduce((a, b) => a + b, 0) / connectionValues.length);

        res.status(200).json({
            labels: intervals.map(i => i.label),
            connections: intervals.map(i => i.connections),
            messages: intervals.map(i => i.messages),
            peak: peak,
            average: average,
            current: currentConnections
        });
    } catch (error) {
        logger.error('getChartStats hatası:', error);
        return handleError(error, res, 'Grafik istatistikleri alınırken bir hata oluştu');
    }
};

module.exports = {
    list,
    create,
    update,
    remove,
    regenerateKey,
    getDetails,
    updateConfig,
    getConnectedClients,
    getMessageStats,
    getChartStats
};
