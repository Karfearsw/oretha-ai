# syntax=docker/dockerfile:1
# Tinker Local image: Oretha running on the owner's own computer.
# Multi-stage build -> Next.js standalone server + Prisma CLI for
# entrypoint migrations. The Ollama model runs in its own container
# (see docker-compose.yml); no cloud account is required.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Standalone output is opt-in so cloud/Vercel builds are unchanged.
# DATABASE_URL/AUTH_SECRET here are build-time placeholders only; the
# real values are supplied at container start and never baked in.
# Build-time DATABASE_URL below is a placeholder: skip build-time
# migration here; the entrypoint migrates the real /data volume.
ENV NEXT_OUTPUT_STANDALONE=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    ORETHA_SKIP_BUILD_MIGRATE=1 \
    DATABASE_URL=file:/tmp/oretha-build.db \
    AUTH_SECRET=build-only-placeholder-not-used-at-runtime
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    ORETHA_TINKER=1
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 1001 oretha \
  && useradd --system --uid 1001 --gid oretha --home-dir /app oretha \
  && mkdir -p /data \
  && chown oretha:oretha /data

# Prisma CLI for entrypoint migrations (prisma migrate deploy). It is
# installed before the standalone output is copied over it, so the
# standalone server's own node_modules wins on any shared package.
# Keep this version in step with package.json.
RUN npm init -y >/dev/null \
  && npm install --no-save --package-lock=false --no-audit --no-fund prisma@7.10.0 \
  && npm cache clean --force

COPY --from=builder --chown=oretha:oretha /app/.next/standalone ./
COPY --from=builder --chown=oretha:oretha /app/.next/static ./.next/static
COPY --from=builder --chown=oretha:oretha /app/public ./public
COPY --chown=oretha:oretha prisma ./prisma
COPY --chown=oretha:oretha prisma.config.ts ./prisma.config.ts
COPY tinker/entrypoint.sh /usr/local/bin/oretha-tinker-entrypoint
RUN chmod +x /usr/local/bin/oretha-tinker-entrypoint \
  && chown -R oretha:oretha /app/.next /data

USER oretha
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["oretha-tinker-entrypoint"]
CMD ["node", "server.js"]
