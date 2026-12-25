const User = require('../models/User');
const logger = require('../config/logger');
const { handleError } = require('../utils/errorHandler');
const { generateToken } = require('../utils/token');

const login = async (req, res) => {
    try {
        let { email, password } = req.body;

        if (typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ error: 'Geçersiz veri tipi' });
        }

        if (!email || !password) {
            return res.status(400).json({ error: 'E-posta ve şifre zorunludur' });
        }

        const user = await User.findByEmail(email);
        if (!user) {
            return res.status(401).json({ error: 'E-posta veya şifre hatalı' });
        }

        const isValidPassword = await User.verifyPassword(password, user.password);
        if (!isValidPassword) {
            return res.status(401).json({ error: 'E-posta veya şifre hatalı' });
        }

        const token = generateToken(user.id);
        logger.info(`Kullanıcı girişi: ${email}`);

        res.status(200).json({
            message: 'Giriş başarılı',
            token: token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        });
    } catch (error) {
        return handleError(error, res, 'Giriş sırasında bir hata oluştu. Lütfen daha sonra tekrar deneyin.');
    }
};

module.exports = { login };
