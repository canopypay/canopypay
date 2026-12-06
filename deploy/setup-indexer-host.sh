#!/usr/bin/env bash
# One time, on the server, as the deploy user: puts indexer.canopypay.site in front of the
# indexer. Asks for the sudo password to install the nginx site.
set -euo pipefail
cd "$(dirname "$0")"

HOST=indexer.canopypay.site
SITE=/etc/nginx/sites-available/$HOST
LE=/home/cuyvps/le

# Port 80 only at first: nginx will not load the HTTPS block before its certificate exists.
sed -n '/^server {/,/^}/p;/^}/q' "$HOST.conf" | sudo tee "$SITE" >/dev/null
sudo ln -sf "$SITE" "/etc/nginx/sites-enabled/$HOST"
sudo nginx -t && sudo systemctl reload nginx

certbot certonly --webroot -w /home/cuyvps/acme -d "$HOST" \
  --config-dir "$LE/config" --work-dir "$LE/work" --logs-dir "$LE/logs"

sudo cp "$HOST.conf" "$SITE"
sudo nginx -t && sudo systemctl reload nginx
# A reload takes a moment; until it lands nginx still answers with the catch-all certificate.
curl -fsS --retry 5 --retry-delay 2 --retry-all-errors "https://$HOST/ready" >/dev/null &&
  echo "SETUP_OK https://$HOST"
