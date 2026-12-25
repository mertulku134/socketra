const cors = require('cors');
const logger = require('../config/logger');
const { isOriginAllowed } = require('../config/origins');

const corsOptions = {
    origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
            callback(null, true);
        } else {
            logger.warn(`CORS: İzin verilmeyen origin: ${origin}`);
            callback(Object.assign(new Error('Origin denied'), { status: 403 }));
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: [],
    maxAge: 86400
};

module.exports = cors(corsOptions);
