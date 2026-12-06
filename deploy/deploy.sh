#!/usr/bin/env bash
# Builds the indexer and web images and swaps the containers; puts the previous web image back
# if the new one does not answer. Run on the server, detached from the SSH session, or the
# build is cancelled:
#   setsid nohup deploy/deploy.sh > ~/canopy-deploy.log 2>&1 < /dev/null &
set -euo pipefail
cd "$(dirname "$0")/.."

WEB=canopypay-web
INDEXER=canopypay-indexer
NETWORK=canopypay

start_web() {
  docker rm -f "$WEB" >/dev/null 2>&1 || true
  docker run -d --name "$WEB" --network "$NETWORK" --restart unless-stopped \
    -p 127.0.0.1:3200:3000 --env-file apps/web/.env.local \
    -e INDEXER_URL="http://$INDEXER:42069" "$1" >/dev/null
}

git pull -q
# The landing page is not kept in git; without it canopypay.site would be a 404.
test -f apps/web/public/landing.html
test -f apps/web/.env.local
docker network create "$NETWORK" >/dev/null 2>&1 || true

# Both images are built before anything is swapped: a starting indexer and a build compete for
# the processor, and a starved build gets cancelled.
docker build -t "$INDEXER" -f apps/indexer/Dockerfile .
# What runs now is what to go back to, not whatever was built last.
previous=$(docker inspect -f '{{.Image}}' "$WEB" 2>/dev/null || true)
docker build -t "$WEB" .

# The indexer starts from an empty store and catches up in under a minute. Until it is ready
# the web app reads logs from the node, so the indexer never blocks a deploy.
docker rm -f "$INDEXER" >/dev/null 2>&1 || true
indexer_env=()
if [ -f apps/indexer/.env.local ]; then indexer_env=(--env-file apps/indexer/.env.local); fi
docker run -d --name "$INDEXER" --network "$NETWORK" --restart unless-stopped \
  -p 127.0.0.1:42069:42069 "${indexer_env[@]}" "$INDEXER" >/dev/null

start_web "$WEB"
for _ in $(seq 20); do
  if curl -fsS -o /dev/null http://127.0.0.1:3200/new; then
    echo "DEPLOY_OK $(git rev-parse --short HEAD)"
    exit 0
  fi
  sleep 3
done

if [ -n "$previous" ]; then
  start_web "$previous"
  echo "DEPLOY_FAILED, the previous image is running again"
else
  echo "DEPLOY_FAILED, there was no previous image to go back to"
fi
exit 1
