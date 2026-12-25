// apiAuth'tan sonra çalışır: kullanıcının admin olup olmadığını kontrol eder.
// Kullanım: app.get('/api/admin/...', apiAuth, requireAdmin, handler)

const requireAdmin = (req, res, next) => {
    if (!req.user || Number(req.user.is_admin) !== 1) {
        return res.status(403).json({ error: 'Bu işlem için yönetici yetkisi gerekli' });
    }
    next();
};

module.exports = requireAdmin;
