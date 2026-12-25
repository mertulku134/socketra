const fs = require('node:fs/promises');
const path = require('node:path');

async function ensureSchema(pool) {
    // Only the bundled CREATE TABLE statements run here. Existing data is preserved.
    const sql = await fs.readFile(path.join(__dirname, '../../database/schema.sql'), 'utf8');
    for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) {
        await pool.query(statement);
    }
    await pool.query('SELECT is_admin, password FROM users LIMIT 0');
    // This distribution runs a single application process. No sockets survive startup.
    await pool.query('UPDATE project_statistics SET connected_clients = 0 WHERE connected_clients <> 0');
}

module.exports = { ensureSchema };
