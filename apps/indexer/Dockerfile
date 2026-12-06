# syntax=docker/dockerfile:1
# The Canopy indexer. Build from the repository root: docker build -f apps/indexer/Dockerfile .
FROM node:24-slim
ENV HUSKY=0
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
# Low priority, for the reason given in the web Dockerfile.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
  nice -n 19 pnpm install --frozen-lockfile --store-dir /pnpm-store --filter "@canopypay/indexer..."

COPY packages packages
COPY apps/indexer apps/indexer
RUN chown -R node:node apps/indexer
USER node
WORKDIR /app/apps/indexer
EXPOSE 42069
# Ready means the backfill is done; until then the app reads logs from the node.
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:42069/ready').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node_modules/.bin/ponder", "start", "--schema", "canopy"]
