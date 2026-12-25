# Operating Socketra

## Network and configuration

Use a dedicated host name at the root path. The Compose stack publishes only the app on `127.0.0.1:3000`. The installer accepts the browser-facing origin. It does not configure DNS or TLS. For a single Caddy instance on the host, point DNS to the host, allow ports 80 and 443, and use this Caddyfile.

```caddyfile
push.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

Set `APP_URL=https://push.example.org` and `TRUST_PROXY=1` in `.env` for this topology. Keep `TRUST_PROXY=0` for direct access. With other proxies, forward the original host, protocol, client IP and WebSocket upgrade headers. Set the upstream read timeout above 85 seconds. Use HTTPS for remote access.

| Variable | Purpose |
| --- | --- |
| APP_URL | Exact console origin including the protocol and any nonstandard port |
| PORT | Host port in Compose, listening port in native mode |
| CORS_ORIGIN | Comma-separated additional web app origins, also manageable via the admin console |
| AUTH_ORIGINS | Comma-separated trusted authorization service origins. Empty disables private user subscriptions |
| AUTH_TIMEOUT | Authorization timeout in milliseconds, default 5000 |
| TOKEN_SECRET | Random signing secret. Changing it invalidates existing panel login tokens |
| MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD | Dedicated database and account. Created on initial Compose volume setup |
| MYSQL_ROOT_PASSWORD | Only passed to MySQL during Compose setup |
| REDIS_PASSWORD | Password for the dedicated Redis service |
| MYSQL_HOST, MYSQL_PORT, REDIS_HOST, REDIS_PORT | Native connections. Compose uses internal service names and default ports |
| LOG_LEVEL | Application log level, default info |

Apply settings with `docker compose up -d --wait`. Do not regenerate an existing installation's secrets. Changing MySQL environment variables alone does not update accounts inside a populated database.

## Private channels

1. Set `AUTH_ORIGINS=https://api.example.org` and recreate the app.
2. In the project settings, save `https://api.example.org/socketra/auth`. Select a dedicated, trusted HTTPS service. The app container must be able to reach it. The setting is independent from browser CORS.
3. Connect your client with `auth: { token: userToken }` and subscribe to a channel such as `private-order-7`. Socketra sends the request below to the configured endpoint.

```http
POST /socketra/auth HTTP/1.1
Authorization: Bearer <application-user-token>
Content-Type: application/json

{"socket_id":"...","channel_name":"private-order-7"}
```

Verify the token and the user's rights to the exact channel. Return 200 to allow or 403 to deny. Redirects are disabled. Subscription allows reading and sending messages on that channel. Enforce sensitive write operations in your own backend. Project keys bypass the callback. Use a separate trusted Redis network for each installation.

## Health, updates and backups

- `docker compose ps` shows service health. `docker compose logs --tail=100 app` shows application logs. Keep credentials and user data out of shared logs.
- `/health` checks the application process. `/ready` checks both storage services. `/status` shows the service summary.
- If login is rejected after changing domains, check the exact browser origin against `APP_URL` and recreate the app. If a private subscription fails, check both the origin allowlist and the project endpoint.
- Back up the private `.env` and database together. On a POSIX host, create a backup outside the repository with the command below. Test restores on a separate empty installation.

```sh
umask 077
docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysqldump --no-tablespaces --single-transaction -u "$MYSQL_USER" "$MYSQL_DATABASE"' > ../socketra-backup.sql
```

To restore into a separate empty stack with matching credentials, start the dependencies, import the backup and then start the app.

```sh
docker compose up -d --wait mysql redis
docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"' < ../socketra-backup.sql
docker compose up -d --build --wait
```

Keep the project directory name or Compose project name stable so Docker reuses the correct volumes. Run `docker compose down` to stop while retaining data. The `--volumes` flag removes stored data. After backing up and reviewing changes, update the source and run `docker compose up -d --build --wait`.

## Existing installations

This release targets new installations with one app process. For older installations, test a database copy first. Keep the previous database name and credentials, set the correct public URL and check `database/schema.sql`. Startup creates missing tables but does not migrate existing columns. Legacy migrations are for manual review only.

Registration through the API has been removed. Reconfigure any origins previously embedded in source code. Private channel callbacks require an explicit allowlist. Redis publications now require a channel or room on `project_{id}_*`. Unscoped global broadcasts are no longer accepted. Connection counts reset on process start. Running multiple app replicas would duplicate Redis message counts and scheduled samples.
