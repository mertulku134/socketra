# Socketra

Run a Socket.IO server on your own infrastructure. Publish events from a trusted backend through Redis, authorize private channel subscriptions with your own API, and inspect connections in the built-in console.

[**Install**](#install) · [Türkçe kurulum](README.tr.md#kurulum) · [Operations](OPERATIONS.md) · [ISC license](LICENSE)

The console and integration guides are in Turkish. The web UI serves its scripts, styles, icons, and Socket.IO client locally. No external Socketra account is required.

## Screenshots

These screenshots show a local installation with sample data.

### Dashboard

Compare active connections, message counts and the most recent message across projects.

![Socketra dashboard showing four projects, their status, open connections and message totals](docs/screenshots/dashboard.jpg)

### Project details

Follow a single project's traffic over 24 hours and see channel subscriptions and Redis events as they arrive.

![Order tracking project with a 24-hour connection chart and a live event log](docs/screenshots/project-detail.jpg)

## Install

Install Git and Docker with Compose v2 (including `--wait` support). On Linux or macOS, the setup script uses Docker to generate credentials, so the host does not need Node.js.

### Linux and macOS

Replace `you@example.org` with your own email before running the last command.

```sh
git clone https://github.com/mertulku134/socketra.git
cd socketra
sh scripts/quick-setup.sh
docker compose exec app node scripts/account.js admin you@example.org
```

Save the generated password when it appears. Open [localhost:3000](http://localhost:3000), sign in and choose **Yeni proje**. The **Kurulum** tab contains a working JavaScript example for your project.

### Windows

Start Docker Desktop with Linux containers and install Node.js 22+. In PowerShell, run the following commands.

```powershell
git clone https://github.com/mertulku134/socketra.git
cd socketra
node scripts/setup.js
docker compose up -d --build --wait
docker compose exec app node scripts/account.js admin you@example.org
```

### Verify the installation

Run `docker compose ps` in the repository directory. The app, MySQL and Redis should all report **healthy**. Open [the readiness endpoint](http://localhost:3000/ready) to check for `{"ready":true}`. If a service fails, inspect `docker compose logs --tail=100 app mysql redis`.

Setup generates a private `.env` with separate session-signing, database and Redis credentials. It preserves an existing file. The first startup creates the database tables. There are no default users or public registrations. For a second account use `docker compose exec app node scripts/account.js member colleague@example.org`.

### Deploy on your own domain

The app binds to loopback. Pass your HTTPS origin to the installer, e.g. `sh scripts/quick-setup.sh https://push.example.org`. Configure a WebSocket reverse proxy using the [deployment guide](OPERATIONS.md). For a private evaluation, keep the defaults and use `ssh -L 3000:127.0.0.1:3000 user@server` from your workstation.

## Send a first message

Install `socket.io-client` in your application. Replace 1 with your project ID and set the origin to your Socketra instance. Add your web application's origin in **Yönetim → CORS Ayarları** if it runs on another origin.

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000/project-1', {
  auth: { token: 'public-demo' }
});
const channel = 'public-test';
socket.on('message-received', console.log);
socket.on('notice', console.log);
socket.on('connect', () => {
  socket.emit('subscribe', { channel }, result => {
    if (result.ok) socket.emit('message', { channel, data: 'Hello' });
    else console.error(result.error);
  });
});
```

Keep the client connected. In a POSIX shell, publish a notice from the Compose directory using the same project ID.

```sh
docker compose exec -T redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli -x PUBLISH project_1_events' <<'JSON'
{"channel":"public-test","event":"notice","data":{"text":"Hello from Redis"}}
JSON
```

For a backend in the same Compose network use host `redis`, port `6379` and the generated Redis password. Restrict Redis access to trusted services. The admin console shows active sockets, channel memberships, message totals and connection history. Open `/docs` for Laravel, Node.js, React Native and browser examples.

## Access model

- The demo token is a public placeholder. Anyone who can connect can subscribe and send to `public-*` channels. Never send sensitive data there.
- For `private-*` or `presence-*` channels, pass a user token from your application. Configure `AUTH_ORIGINS` and the project's authorization endpoint as described in [Operations](OPERATIONS.md). Your backend decides membership at subscription time. Both prefixes use the same check.
- Keep the project `app_key` on a trusted backend. It grants access to all channels in that project. Console login tokens are separate.
- Use one app process per deployment. MySQL stores accounts, settings, projects and sampled counters. Redis Pub/Sub delivers live events without a replay history. Persist business messages in your application.

## Development

Use Node.js 22+, MySQL 8 and Redis 7. Run `npm ci` and `node scripts/setup.js`. Create a dedicated empty database and user with privileges on that database, then set the native MySQL and Redis values in `.env`. Start with `npm start`. In another terminal run `npm run account -- admin you@example.org`.

Run `npm test` for configuration checks. GitHub Actions also builds a disposable stack and runs `docker compose exec -T -e SOCKETRA_TEST=1 app npm run smoke`. The integration check creates and removes test data. Only run it in a dedicated test environment.

See [Operations](OPERATIONS.md) for backups, upgrades and compatibility changes.
