# The dashboard at app.canopypay.site. Build from the repository root.
FROM node:24-slim
ENV HUSKY=0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile \
  && pnpm --filter @canopypay/web build \
  && chown -R node:node apps/web/.next
USER node
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
