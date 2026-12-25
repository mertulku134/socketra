const Redis = require('ioredis');
const logger = require('./logger');

const redisConfig = {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: process.env.REDIS_PORT || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    retryStrategy(times) {
        const delay = Math.min(times * 50, 2000);
        return delay;
    },
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false
};

const pubClient = new Redis(redisConfig);
const subClient = new Redis(redisConfig);

pubClient.on('connect', () => {
    logger.info('Redis Publisher bağlantısı kuruldu');
});

pubClient.on('error', (err) => {
    logger.error('Redis Publisher hatası:', err);
});

pubClient.on('close', () => {
    logger.warn('Redis Publisher bağlantısı kapandı');
});

subClient.on('connect', () => {
    logger.info('Redis Subscriber bağlantısı kuruldu');
});

subClient.on('error', (err) => {
    logger.error('Redis Subscriber hatası:', err);
});

subClient.on('close', () => {
    logger.warn('Redis Subscriber bağlantısı kapandı');
});

process.on('SIGINT', async () => {
    logger.info('Redis bağlantıları kapatılıyor...');
    await pubClient.quit();
    await subClient.quit();
    process.exit(0);
});

module.exports = { pubClient, subClient, redisConfig };