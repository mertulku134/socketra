require('dotenv').config({ quiet: true });
const { validateRuntime } = require('./src/config/runtime');
const { port: PORT } = validateRuntime(process.env);
const { ensureSchema } = require('./src/config/schema');
const http = require('http');
const express = require('express');
const path = require('path');
const initServer = require('./src/app');
const logger = require('./src/config/logger');
const { pool, testConnection } = require('./src/config/mysql');
const { pubClient } = require('./src/config/redis');
const Project = require('./src/models/Project');
const ProjectConfig = require('./src/models/ProjectConfig');
const ProjectStats = require('./src/models/ProjectStats');
const { login } = require('./src/controllers/authController');
const projectController = require('./src/controllers/projectController');
const apiAuth = require('./src/middleware/apiAuth');
const requireAdmin = require('./src/middleware/adminAuth');
const adminController = require('./src/controllers/adminController');
const origins = require('./src/config/origins');
const { getTokenPayload } = require('./src/utils/token');
const { revokeToken } = require('./src/utils/tokenBlacklist');
const {
    securityMiddleware,
    apiRateLimiter,
    authRateLimiter,
    sanitizeInput,
    validateLogin,
    validateProject,
    validateProjectId,
    noSniff,
    xssProtection,
    frameGuard
} = require('./src/middleware/security');
const corsMiddleware = require('./src/middleware/cors');

const app = express();
app.set('trust proxy', Number(process.env.TRUST_PROXY || 0));

app.use(corsMiddleware);
app.use(securityMiddleware);
app.use(noSniff);
app.use(xssProtection);
app.use(frameGuard);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(sanitizeInput);

app.use('/api', apiRateLimiter);

app.get('/', (req, res) => {
    res.redirect('/dashboard');
});

app.get('/auth', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'auth.html'));
});

app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/project/:id', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'project.html'));
});

app.get('/docs', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'docs.html'));
});

app.get('/status', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'status.html'));
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        service: 'socketra'
    });
});

async function status(req, res) {
    const [mysql, redis] = await Promise.all([
        testConnection(), pubClient.ping().then(reply => reply === 'PONG', () => false)
    ]);
    const ready = mysql && redis;
    if (req.path === '/ready') return res.status(ready ? 200 : 503).json({ ready });
    res.json({
        server: ready ? 'online' : 'degraded',
        version: require('./package.json').version,
        timestamp: new Date().toISOString(),
        uptime: { seconds: Math.floor(process.uptime()) },
        services: { mysql: mysql ? 'online' : 'offline', redis: redis ? 'online' : 'offline' }
    });
}
app.get('/ready', status);
app.get('/api/status', status);

app.post('/api/auth/login', authRateLimiter, validateLogin, login);
app.post('/api/auth/logout', apiAuth, async (req, res) => {
    try {
        const payload = getTokenPayload(req.token);
        await revokeToken(req.token, payload?.timestamp);
    } catch (error) {
        logger.error('Logout token iptal hatası:', error);
    }
    res.status(200).json({ message: 'Çıkış başarılı' });
});
app.get('/api/auth/me', apiAuth, async (req, res) => {
    res.status(200).json({ user: req.user });
});

app.get('/api/projects', apiAuth, projectController.list);
app.post('/api/projects', apiAuth, validateProject, projectController.create);
app.post('/api/projects/:id/regenerate-key', apiAuth, validateProjectId, projectController.regenerateKey);
app.put('/api/projects/:id/config', apiAuth, validateProjectId, projectController.updateConfig);
app.get('/api/projects/:projectId/stats', apiAuth, validateProjectId, async (req, res) => {
    try {
        const projectId = parseInt(req.params.projectId);

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        const stats = await ProjectStats.getByProjectId(projectId);
        
        res.status(200).json({
            project_id: projectId,
            project_name: project.name,
            connected_clients: stats.connected_clients || 0,
            total_messages: stats.total_messages || 0,
            last_message_at: stats.last_message_at || null,
            updated_at: stats.updated_at
        });
    } catch (error) {
        logger.error('Stats endpoint hatası:', error);
        res.status(500).json({ error: 'Sunucu hatası' });
    }
});

app.get('/api/projects/:projectId/config', apiAuth, validateProjectId, async (req, res) => {
    try {
        const projectId = parseInt(req.params.projectId);

        if (isNaN(projectId)) {
            return res.status(400).json({ error: 'Geçersiz proje ID' });
        }

        const project = await Project.findById(projectId);
        if (!project) {
            return res.status(404).json({ error: 'Proje bulunamadı' });
        }

        if (project.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Bu projeye erişim yetkiniz yok' });
        }

        const config = await ProjectConfig.getByProjectId(projectId);
        
        res.status(200).json({
            project_id: projectId,
            project_name: project.name,
            config: config
        });
    } catch (error) {
        logger.error('Config endpoint hatası:', error);
        res.status(500).json({ error: 'Sunucu hatası' });
    }
});

app.get('/api/projects/:id', apiAuth, validateProjectId, projectController.getDetails);
app.put('/api/projects/:id', apiAuth, validateProjectId, projectController.update);
app.delete('/api/projects/:id', apiAuth, validateProjectId, projectController.remove);
app.get('/api/projects/:id/clients', apiAuth, validateProjectId, projectController.getConnectedClients);
app.get('/api/projects/:id/messages', apiAuth, validateProjectId, projectController.getMessageStats);
app.get('/api/projects/:id/stats/:period', apiAuth, validateProjectId, projectController.getChartStats);

// --- Yönetim (admin) API'si ---
app.get('/api/admin/stats', apiAuth, requireAdmin, adminController.getStats);
app.get('/api/admin/users', apiAuth, requireAdmin, adminController.listUsers);
app.get('/api/admin/projects', apiAuth, requireAdmin, adminController.listProjects);
app.get('/api/admin/cors', apiAuth, requireAdmin, adminController.getCors);
app.put('/api/admin/cors', apiAuth, requireAdmin, adminController.updateCors);
app.patch('/api/admin/projects/:id/status', apiAuth, requireAdmin, validateProjectId, adminController.updateProjectStatus);
app.delete('/api/admin/projects/:id', apiAuth, requireAdmin, validateProjectId, adminController.deleteProject);

app.use((err, req, res, next) => {
    logger.error('Express hata:', err);
    res.status(err.status || 500).json({
        error: process.env.NODE_ENV === 'production' 
            ? 'Sunucu hatası' 
            : err.message
    });
});

app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint bulunamadı' });
});

const server = http.createServer(app);

async function startServer() {
    await ensureSchema(pool);
    await pubClient.ping();
    await origins.refreshOrigins();
    setInterval(origins.refreshOrigins, 60000).unref();
    const io = initServer(server);
    app.set('io', io);
    server.listen(PORT, () => {
        logger.info('Socketra listening on port ' + PORT);
        require('./src/services/statsScheduler').startScheduler(io);
    });
}

startServer().catch(error => {
    logger.error('Startup failed: ' + error.message);
    process.exit(1);
});

server.on('error', (error) => {
    logger.error('HTTP sunucu hatası:', error);
    process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    logger.error('Yakalanmamış Promise reddi:', { reason, promise });
});

process.on('uncaughtException', (error) => {
    logger.error('Yakalanmamış exception:', error);
    process.exit(1);
});