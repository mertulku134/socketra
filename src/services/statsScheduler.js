const cron = require('node-cron');
const Project = require('../models/Project');
const ProjectStats = require('../models/ProjectStats');
const ProjectStatsHistory = require('../models/ProjectStatsHistory');
const logger = require('../config/logger');

let io = null;

function setIO(socketIO) {
    io = socketIO;
}

async function takeSnapshot(periodType) {
    try {
        logger.info(`[Scheduler] ${periodType} snapshot başlatılıyor...`);
        
        const projects = await Project.findAll();
        let snapshotCount = 0;

        for (const project of projects) {
            try {
                // Gerçek zamanlı bağlı client sayısını al
                let connectedClients = 0;
                if (io) {
                    const namespace = `/project-${project.id}`;
                    const nsp = io.of(namespace);
                    const sockets = await nsp.fetchSockets();
                    connectedClients = sockets.length;
                }

                // Toplam mesaj sayısını al
                const stats = await ProjectStats.getByProjectId(project.id);
                const totalMessages = stats?.total_messages || 0;

                // Snapshot oluştur
                await ProjectStatsHistory.createSnapshot(
                    project.id,
                    connectedClients,
                    totalMessages,
                    periodType
                );

                snapshotCount++;
            } catch (error) {
                logger.error(`[Scheduler] Project ${project.id} snapshot hatası:`, error);
            }
        }

        logger.info(`[Scheduler] ✅ ${periodType} snapshot tamamlandı - ${snapshotCount} proje`);
    } catch (error) {
        logger.error(`[Scheduler] Snapshot hatası:`, error);
    }
}

function startScheduler(socketIO) {
    setIO(socketIO);
    logger.info('[Scheduler] İstatistik scheduler başlatılıyor...');

    // Her 5 dakikada bir - 5min snapshot
    cron.schedule('*/5 * * * *', async () => {
        await takeSnapshot('5min');
    });

    // Her saat başı - hourly snapshot
    cron.schedule('0 * * * *', async () => {
        await takeSnapshot('hourly');
    });

    // Her gün gece yarısı - daily snapshot
    cron.schedule('0 0 * * *', async () => {
        await takeSnapshot('daily');
    });

    // Her gün sabah 4'te cleanup
    cron.schedule('0 4 * * *', async () => {
        logger.info('[Scheduler] Cleanup başlatılıyor...');
        await ProjectStatsHistory.cleanup();
    });

    logger.info('[Scheduler] ✅ Scheduler kuruldu:');
    logger.info('  - 5min snapshot: Her 5 dakika');
    logger.info('  - Hourly snapshot: Her saat başı');
    logger.info('  - Daily snapshot: Her gün 00:00');
    logger.info('  - Cleanup: Her gün 04:00');

    // İlk snapshot'ı hemen al
    setTimeout(() => {
        takeSnapshot('5min');
    }, 5000);
}

module.exports = { startScheduler, takeSnapshot };
