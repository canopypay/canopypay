#!/usr/bin/env bash
# Builds the web image and swaps the container; puts the previous image back if the new one
# does not answer. Run on the server, detached from the SSH session, or the build is cancelled:
#   setsid nohup deploy/deploy.sh > ~/canopy-deploy.log 2>&1 < /dev/null &
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE=canopypay-web
start() {
  docker rm -f "$IMAGE" >/dev/null 2>&1 || true
  docker run -d --name "$IMAGE" --restart unless-stopped -p 127.0.0.1:3200:3000 \
    --env-file apps/web/.env.local "$1" >/dev/null
}

git pull -q
# The landing page is not kept in git; without it canopypay.site would be a 404.
test -f apps/web/public/landing.html
docker tag "$IMAGE" "$IMAGE:previous" 2>/dev/null || true
docker build -t "$IMAGE" .

start "$IMAGE"
for _ in $(seq 20); do
  if curl -fsS -o /dev/null http://127.0.0.1:3200/new; then
    echo "DEPLOY_OK $(git rev-parse --short HEAD)"
    exit 0
  fi
  sleep 3
done

start "$IMAGE:previous"
echo "DEPLOY_FAILED, the previous image is running again"
exit 1
