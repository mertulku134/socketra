const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { generate } = require('../scripts/setup');
const { validateRuntime, allowedEndpoint, parseOrigin } = require('../src/config/runtime');

const template = readFileSync('.env.example', 'utf8');
test('Setup generates independent secrets on every installation', () => {
    const values = new Set();
    for (let i = 0; i < 2; i++) {
        const env = require('node:util').parseEnv(generate(template, 'https://push.example.org/'));
        assert.equal(validateRuntime(env).origin, 'https://push.example.org');
        for (const key of ['TOKEN_SECRET','MYSQL_PASSWORD','MYSQL_ROOT_PASSWORD','REDIS_PASSWORD']) {
            assert.match(env[key], /^[a-f0-9]{64}$/);
            values.add(env[key]);
        }
    }
    assert.equal(values.size, 8);
});
test('Setup leaves an existing .env untouched', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'socketra-'));
    const run = () => spawnSync(process.execPath, [path.resolve('scripts/setup.js')], {cwd:dir});
    const file = path.join(dir,'.env');
    const example = path.join(dir,'.env.example');
    writeFileSync(example,template);
    try {
        assert.equal(run().status,0);
        const before = readFileSync(file,'utf8');
        assert.notEqual(run().status,0);
        assert.equal(readFileSync(file,'utf8'),before);
    } finally {
        unlinkSync(example);
        unlinkSync(file);
        rmdirSync(dir);
    }
});
test('Bad configuration fails before opening the server', () => {
    assert.throws(() => validateRuntime({}));
    assert.throws(() => validateRuntime({TOKEN_SECRET:'x'.repeat(40),PORT:'70000'}));
    assert.throws(() => parseOrigin('https://app.example.org/path'));
    assert.throws(() => parseOrigin('file:///'));
});
test('Authorization URLs must match an origin selected by the operator', () => {
    const permitted = 'https://api.example.org, https://two.example.org:9443';
    assert.equal(allowedEndpoint('https://api.example.org/auth',permitted),true);
    assert.equal(allowedEndpoint('https://two.example.org:9443/auth',permitted),true);
    assert.equal(allowedEndpoint('http://api.example.org/auth',permitted),false);
    assert.equal(allowedEndpoint('https://api.example.org/auth',''),false);
    assert.equal(allowedEndpoint('https://other.example.org/auth',permitted),false);
});
test('The console serves all runtime resources locally', () => {
    for (const name of ['dashboard','project','admin','docs','status','auth']) {
        const html = readFileSync('public/' + name + '.html','utf8');
        assert.doesNotMatch(html, /<(script|link)\b[^>]*(src|href)="https?:/i);
        assert.doesNotMatch(html, /<script>/);
    }
});

test('Operator setup stays in the README and off the login screen', () => {
    assert.doesNotMatch(readFileSync('public/auth.html', 'utf8'), /İlk kurulum|scripts\/account\.js|docker compose/i);
    for (const name of ['README.md', 'README.tr.md']) {
        const guide = readFileSync(name, 'utf8');
        assert.match(guide, /sh scripts\/quick-setup\.sh/);
        assert.match(guide, /docker compose exec app node scripts\/account\.js admin/);
    }
});
