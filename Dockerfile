# Shared image for bot / worker / web / migrate. The service command selects
# which app to run (see docker-compose.yml).
FROM node:26.15.0-bookworm-slim

# The slim base has no compilers, dev libraries, git or ssh client: every native
# dependency ships a prebuilt binary. curl is what the compose healthchecks call.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*

# pnpm via corepack (version pinned by package.json "packageManager")
RUN corepack enable

WORKDIR /app

# Install with dev deps (tsx + astro are needed to run/build) BEFORE NODE_ENV
# is set to production, so pnpm doesn't prune them. --frozen-lockfile (as in CI)
# installs exactly what pnpm-lock.yaml pins and fails if it drifts from package.json.
COPY . .
RUN pnpm install --frozen-lockfile

# Build the Astro web app (bot + worker run via tsx, no build step needed).
RUN pnpm --filter @dejavue/web build

ENV NODE_ENV=production
# Overridden per service in docker-compose.yml.
CMD ["pnpm", "--filter", "@dejavue/bot", "start"]
