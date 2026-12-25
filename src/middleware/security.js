const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const logger = require('../config/logger');

const securityMiddleware = helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            fontSrc: ["'self'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", "data:"],
            connectSrc: ["'self'", "wss:", "ws:"],
            upgradeInsecureRequests: null
        }
    },
    crossOriginEmbedderPolicy: false,
    hsts: process.env.APP_URL?.startsWith('https://') ? { maxAge: 31536000, includeSubDomains: false } : false
});

const apiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    message: 'Çok fazla istek gönderdiniz. Lütfen 15 dakika sonra tekrar deneyin.',
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => {
        return req.path === '/status';
    }
});

const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: 'Çok fazla giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.',
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true
});

const clean = (value) => value.trim().replace(/[<>]/g, '');

const sanitizeInput = (req, res, next) => {
    if (req.body) {
        Object.keys(req.body).forEach(key => {
            if (key !== 'password' && typeof req.body[key] === 'string') {
                req.body[key] = clean(req.body[key]);
            }
        });
    }
    // Express 5'te req.query salt-okunur bir getter'dır; tüm nesneyi yeniden
    // atamak (req.query = ...) hata fırlatır. Bu yüzden getter'ın döndürdüğü
    // nesnenin alanlarını yerinde güncelliyoruz ve olası hataları yutuyoruz.
    if (req.query) {
        try {
            Object.keys(req.query).forEach(key => {
                if (typeof req.query[key] === 'string') {
                    req.query[key] = clean(req.query[key]);
                }
            });
        } catch (error) {
            logger.warn(`sanitizeInput query sanitizasyonu atlandı: ${error.message}`);
        }
    }
    next();
};

const validateLogin = [
    body('email')
        .trim()
        .isEmail()
        .withMessage('Geçerli bir e-posta adresi giriniz')
        .normalizeEmail(),
    body('password')
        .notEmpty()
        .withMessage('Şifre gereklidir')
        .isLength({ min: 1, max: 128 })
        .withMessage('Şifre çok uzun')
        .custom((value) => {
            if (value.includes('<') || value.includes('>')) {
                throw new Error('Şifre geçersiz karakterler içeriyor');
            }
            return true;
        }),
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: errors.array()[0].msg 
            });
        }
        next();
    }
];

const validateProject = [
    body('name')
        .trim()
        .escape()
        .isLength({ min: 1, max: 255 })
        .withMessage('Proje adı 1-255 karakter arasında olmalıdır')
        .matches(/^[a-zA-Z0-9ğüşıöçĞÜŞİÖÇ\s\-_]+$/)
        .withMessage('Proje adı geçersiz karakterler içeriyor')
        .custom((value) => {
            if (value.includes('<') || value.includes('>') || value.includes('script')) {
                throw new Error('Proje adı güvenlik riski içeriyor');
            }
            return true;
        }),
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                error: errors.array()[0].msg 
            });
        }
        next();
    }
];

const validateProjectId = (req, res, next) => {
    const id = parseInt(req.params.id || req.params.projectId);
    if (isNaN(id) || id <= 0) {
        return res.status(400).json({ error: 'Geçersiz proje ID' });
    }
    req.params.id = id;
    req.params.projectId = id;
    next();
};

const noSniff = (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
};

const xssProtection = (req, res, next) => {
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
};

const frameGuard = (req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    next();
};

module.exports = {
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
};
