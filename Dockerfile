# syntax=docker/dockerfile:1
# The dashboard at app.canopypay.site. Build from the repository root.
FROM node:24-slim
ENV HUSKY=0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN corepack enable

# Manifests first, so the install layer is reused until a dependency changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/agents/package.json packages/agents/
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/sdk/package.json packages/sdk/
# Only what the web app needs; the package store survives between builds.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
  pnpm install --frozen-lockfile --store-dir /pnpm-store --filter "@canopypay/web..."

COPY . .
RUN pnpm --filter @canopypay/web build && chown -R node:node apps/web/.next
USER node
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
