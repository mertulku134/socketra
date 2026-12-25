const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const { parseOrigin } = require('../src/config/runtime');

function generate(template, url) {
    const origin = parseOrigin(url);
    return template.replace(/^APP_URL=.*$/m, 'APP_URL=' + origin)
        .replace(/^(TOKEN_SECRET|MYSQL_PASSWORD|MYSQL_ROOT_PASSWORD|REDIS_PASSWORD)=$/gm,
            (_, name) => name + '=' + randomBytes(32).toString('hex'));
}

if (require.main === module) {
    try {
        const content = generate(fs.readFileSync('.env.example', 'utf8'), process.argv[2] || 'http://localhost:3000');
        fs.writeFileSync('.env', content, { flag: 'wx', mode: 0o600 });
        console.log('Created .env. Keep it private and back it up with your database.');
    } catch (error) {
        console.error(error.code === 'EEXIST' ? 'Existing .env left untouched.' : error.message);
        process.exitCode = 1;
    }
}
module.exports = { generate };
