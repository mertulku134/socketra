// Integration check for a disposable Compose stack. Never use on the live database.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { execFileSync } = require('node:child_process');
const { io } = require('socket.io-client');
const { pool } = require('../src/config/mysql');
const { pubClient, subClient } = require('../src/config/redis');

const host = 'http://127.0.0.1:' + (process.env.PORT || 3000);
const headers = { 'Content-Type': 'application/json', Origin: process.env.APP_URL };
const email = 'check-' + randomUUID() + '@example.org';
async function api(path, method = 'GET', body, status = 200) {
    const response = await fetch(host + path, { method, headers, body: JSON.stringify(body) });
    assert.equal(response.status, status, method + ' ' + path + ' returned ' + response.status);
    return response.json();
}

async function main() {
    const output = execFileSync(process.execPath, ['scripts/account.js','admin',email], { encoding: 'utf8' });
    const password = output.match(/Password: (\S+)/)[1];
    await api('/ready');
    await api('/api/auth/register','POST',{},404);
    headers.Authorization = 'Bearer ' + (await api('/api/auth/login','POST',{email,password})).token;
    assert.equal((await api('/api/auth/me')).user.is_admin, 1);
    await api('/api/admin/stats');
    const { project } = await api('/api/projects','POST',{name:'Integration test'},201);
    const base = '/api/projects/' + project.id;
    await api(base + '/config','PUT',{config_key:'auth_endpoint',config_value:'https://invalid.example/auth'},400);
    await api(base + '/config','PUT',{config_key:'auth_endpoint',config_value:''});
    const options = { transports: ['websocket'], reconnection: false, extraHeaders: { Origin: headers.Origin } };
    const socket = io(host + '/project-' + project.id, { ...options, auth: {token: randomUUID()} });
    const monitor = io(host + '/monitor-' + project.id, { ...options, auth: {token: headers.Authorization.slice(7)} });
    try {
        const wait = (client, event) => once(client, event, {signal: AbortSignal.timeout(6000)});
        await Promise.all([wait(socket, 'connect'), wait(monitor, 'connect')]);
        const channel = 'public-check';
        const emit = (event, body) => socket.timeout(5000).emitWithAck(event, body);
        assert.equal((await emit('subscribe',{channel:'private-check'})).ok,false);
        assert.ok((await emit('subscribe',{channel})).ok);
        assert.ok((await emit('message',{channel,data:'test'})).ok);
        const received = wait(socket, 'notice');
        const observed = wait(monitor, 'redis-message');
        await pubClient.publish('project_' + project.id + '_events', JSON.stringify({channel,event:'notice',data:'ok'}));
        assert.deepEqual(await received, ['ok']);
        await observed;
        const chart = await api(base + '/stats/1h');
        assert.equal(Number(chart.messages.at(-1)), 2);
        assert.equal(chart.current, 1);
        const clients = await api(base + '/clients');
        assert.deepEqual(clients.clients[0].channels, [channel]);
        await api('/api/auth/logout','POST');
        await api('/api/auth/me','GET',undefined,401);
    } finally {
        socket.disconnect();
        monitor.disconnect();
    }
    console.log('OK: account, login, project, subscription, Redis, monitor, chart, logout');
}

if (process.env.SOCKETRA_TEST !== '1') {
    console.error('Run only in a disposable test stack with SOCKETRA_TEST=1');
    process.exit(2);
}
main().catch(error => {
    console.error(error);
    process.exitCode = 1;
}).finally(async () => {
    await pool.execute('DELETE FROM users WHERE email = ?', [email]);
    await pool.end();
    pubClient.disconnect();
    subClient.disconnect();
});
