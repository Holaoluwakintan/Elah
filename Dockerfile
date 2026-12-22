FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8791 ELAH_DATA_DIR=/data
COPY package.json ./
COPY server.js ./
COPY server ./server
COPY index.html realism.html credits.html style.css realism.css sw.js manifest.webmanifest icon.svg og.jpg ./
COPY js ./js
COPY assets ./assets
COPY audio ./audio
COPY vendor ./vendor
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 8791
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8791/healthz || exit 1
CMD ["node", "server.js"]
