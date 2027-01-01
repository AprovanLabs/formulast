# docker build -f deploy/Dockerfile -t formulast .
# One image for every host. docs/deploy.md explains each.
FROM node:24-trixie-slim AS build
RUN corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=1
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY vendor ./vendor
RUN pnpm fetch
COPY . .
# The image is built only when lint, types, and unit tests pass, so no host releases without them.
# CI passes --skip-checks here because another job runs the checks.
ARG BUILD_FLAGS=
RUN pnpm install --offline --frozen-lockfile \
  && if [ -n "$BUILD_FLAGS" ]; then pnpm build $BUILD_FLAGS; else pnpm check; fi

FROM node:24-trixie-slim
WORKDIR /app
COPY --from=build /src/dist ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3800 FRAME_PORT=3801 MALLOC_ARENA_MAX=2
USER 1000:1000
EXPOSE 3800 3801
HEALTHCHECK CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--max-old-space-size=128", "/app/server.mjs"]
