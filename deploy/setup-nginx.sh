#!/usr/bin/env bash
# One-time setup on the server: serve the ACME challenge, issue the certificate, enable the site.
# Run as the deploy user from the repository root. Asks for the sudo password once.
set -euo pipefail

SITE=canopypay.site
CONF="$(cd "$(dirname "$0")" && pwd)/$SITE.conf"
LE="$HOME/le"

# Port 80 only first: the certificate the full site refers to does not exist yet.
sed '/^server {/,/^}/!d;/^}/q' "$CONF" | sudo tee "/etc/nginx/sites-available/$SITE" >/dev/null
sudo ln -sf "/etc/nginx/sites-available/$SITE" "/etc/nginx/sites-enabled/$SITE"
sudo nginx -t && sudo systemctl reload nginx

certbot certonly --non-interactive --webroot -w "$HOME/acme" \
  -d "$SITE" -d "app.$SITE" \
  --config-dir "$LE/config" --work-dir "$LE/work" --logs-dir "$LE/logs"

sudo install -m 644 "$CONF" "/etc/nginx/sites-available/$SITE"
sudo nginx -t && sudo systemctl reload nginx
echo "https://app.$SITE is live"
