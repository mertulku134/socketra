const { pool } = require('../config/mysql');
const User = require('../models/User');
const Project = require('../models/Project');
const Settings = require('../models/Settings');
const origins = require('../config/origins');
const logger = require('../config/logger');
const { handleError } = require('../utils/errorHandler');

const ORIGIN_RE = /^https?:\/\/[^\s/]+$/;

const getStats = async (req, res) => {
    try {
        const [[users]] = await pool.query('SELECT COUNT(*) AS c FROM users');
        const [[projects]] = await pool.query(
            "SELECT COUNT(*) AS total, SUM(status = 'active') AS active FROM projects"
        );
        const [[stats]] = await pool.query(
            'SELECT COALESCE(SUM(total_messages), 0) AS messages, COALESCE(SUM(connected_clients), 0) AS clients FROM project_statistics'
        );

        res.status(200).json({
            users: Number(users.c) || 0,
            projects: Number(projects.total) || 0,
            active_projects: Number(projects.active) || 0,
            total_messages: Number(stats.messages) || 0,
            connected_clients: Number(stats.clients) || 0,
        });
    } catch (error) {
        return handleError(error, res, 'İstatistikler alınamadı');
    }
};

const listUsers = async (req, res) => {
    try {
        const users = await User.listAll();
        res.status(200).json({ users });
    } catch (error) {
        return handleError(error, res, 'Kullanıcılar alınamadı');
    }
};

const listProjects = async (req, res) => {
    try {
        const projects = await Project.listAllWithOwner();
        res.status(200).json({ projects });
    } catch (error) {
        return handleError(error, res, 'Projeler alınamadı');
    }
};

const getCors = async (req, res) => {
    try {
        // En güncel DB değerini oku (cache ile senkron kalmak için tazele).
        await origins.refreshOrigins();
        res.status(200).json({
            origins: origins.getCachedDbOrigins(),      // düzenlenebilir (DB)
            defaults: origins.getFixedOrigins(),
            effective: origins.getAllowedOrigins(),      // tümü birleşik
        });
    } catch (error) {
        return handleError(error, res, 'CORS ayarları alınamadı');
    }
};

const updateCors = async (req, res) => {
    try {
        const { origins: list } = req.body;
        if (!Array.isArray(list)) {
            return res.status(400).json({ error: 'origins bir dizi olmalıdır' });
        }
        const cleaned = [...new Set(list.map((o) => String(o).trim()).filter(Boolean))];
        const invalid = cleaned.filter((o) => !ORIGIN_RE.test(o));
        if (invalid.length) {
            return res.status(400).json({ error: `Geçersiz origin: ${invalid[0]} (örn: https://site.com)` });
        }

        const saved = await Settings.setCorsOrigins(cleaned);
        await origins.refreshOrigins();
        logger.info(`[Admin] CORS origin listesi güncellendi (${saved.length} adet) - User ${req.user.id}`);

        res.status(200).json({
            message: 'CORS ayarları güncellendi',
            origins: origins.getCachedDbOrigins(),
            effective: origins.getAllowedOrigins(),
        });
    } catch (error) {
        return handleError(error, res, 'CORS ayarları güncellenemedi');
    }
};

const updateProjectStatus = async (req, res) => {
    try {
        const projectId = parseInt(req.params.id, 10);
        const { status } = req.body;
        if (!['active', 'inactive', 'suspended'].includes(status)) {
            return res.status(400).json({ error: 'Geçersiz durum' });
        }
        const project = await Project.findById(projectId, true);
        if (!project) return res.status(404).json({ error: 'Proje bulunamadı' });

        await Project.updateStatus(projectId, status);
        logger.info(`[Admin] Proje ${projectId} durumu '${status}' yapıldı - User ${req.user.id}`);
        res.status(200).json({ message: 'Proje durumu güncellendi', status });
    } catch (error) {
        return handleError(error, res, 'Proje durumu güncellenemedi');
    }
};

const deleteProject = async (req, res) => {
    try {
        const projectId = parseInt(req.params.id, 10);
        const project = await Project.findById(projectId, true);
        if (!project) return res.status(404).json({ error: 'Proje bulunamadı' });

        await pool.execute('DELETE FROM projects WHERE id = ?', [projectId]);
        logger.info(`[Admin] Proje ${projectId} silindi - User ${req.user.id}`);
        res.status(200).json({ message: 'Proje silindi' });
    } catch (error) {
        return handleError(error, res, 'Proje silinemedi');
    }
};

module.exports = {
    getStats,
    listUsers,
    listProjects,
    getCors,
    updateCors,
    updateProjectStatus,
    deleteProject,
};
