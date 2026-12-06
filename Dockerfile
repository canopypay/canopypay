# syntax=docker/dockerfile:1
# The dashboard at app.canopypay.site. Build from the repository root.
FROM node:24-slim
ENV HUSKY=0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN corepack enable

# Manifests first, so the install layer is reused until a dependency changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/indexer/package.json apps/indexer/
COPY apps/web/package.json apps/web/
COPY packages/agents/package.json packages/agents/
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/sdk/package.json packages/sdk/
# Only what the web app needs; the package store survives between builds.
# Heavy steps run at low priority: when they starve the Docker client on a shared server, the
# daemon's session health check fails and it cancels the build.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
  nice -n 19 pnpm install --frozen-lockfile --store-dir /pnpm-store --filter "@canopypay/web..."

COPY . .
RUN nice -n 19 pnpm --filter @canopypay/web build && chown -R node:node apps/web/.next
USER node
WORKDIR /app/apps/web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/new').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node_modules/.bin/next", "start"]
