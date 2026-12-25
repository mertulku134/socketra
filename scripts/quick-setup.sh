#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
    docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/work" -w /work \
        node:22-bookworm-slim node scripts/setup.js "${1:-http://localhost:3000}"
else
    echo 'Keeping the existing .env, including APP_URL.'
fi
docker compose up -d --build --wait
echo 'Create an operator with docker compose exec app node scripts/account.js admin you@example.org'
