require('dotenv').config({ quiet: true });
const { randomBytes } = require('node:crypto');
const { isEmail, normalizeEmail } = require('validator');
const { pool } = require('../src/config/mysql');
const User = require('../src/models/User');

async function main() {
    const [role, address = ''] = process.argv.slice(2);
    if (!['admin', 'member'].includes(role) || !isEmail(address)) {
        throw new Error('Usage: node scripts/account.js <admin|member> you@example.org');
    }
    const email = normalizeEmail(address);
    if (!email) throw new Error('Invalid email');
    if (await User.findByEmail(email)) throw new Error('Account exists. No changes made.');
    const password = randomBytes(24).toString('base64url');
    await User.create(email.split('@')[0], email, password, role === 'admin');
    console.log('Account: ' + email + '\nPassword: ' + password);
    console.log('Save this password now. It will not be displayed again.');
}
main().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
}).finally(() => pool.end());
