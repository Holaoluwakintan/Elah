# Public image: build the QA-stripped web bundle (dist-web) in a build
# stage and ship ONLY that bundle + the server. The repo source tree
# (unstripped js/game.js with the ?bot QA bot / window.__elah hook,
# realism/dev pages) never enters the final image, and server.js serves
# dist-web by default and fails closed if the bundle does not verify.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
COPY scripts/build_web.js scripts/strip_qa.js scripts/bundle_exclusions.js scripts/sw_cache.js scripts/build_paths.js ./scripts/
COPY index.html credits.html style.css sw.js manifest.webmanifest icon.svg og.jpg ./
COPY js ./js
COPY assets ./assets
COPY audio ./audio
COPY vendor ./vendor
RUN node scripts/build_web.js && node scripts/build_web.js --check

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8791 ELAH_DATA_DIR=/data ELAH_HOST=0.0.0.0
COPY package.json ./
COPY server.js ./
COPY server ./server
COPY --from=build /app/dist-web ./dist-web
RUN mkdir -p /data && chown -R node:node /data # bundle/server stay root-owned read-only to the runtime user
USER node
EXPOSE 8791
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- "http://127.0.0.1:${PORT:-8791}/healthz" || exit 1 # §108 probe the assigned port, not the default
CMD ["node", "server.js"]
