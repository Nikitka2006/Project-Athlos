# Образ приложения ATHLOS: собирается клиент, затем в чистый образ копируется только нужное для запуска.
#   docker build -t athlos .          (обычно запускается через docker compose up --build)

# ---- этап 1: сборка клиента ----
FROM node:22-alpine AS client
WORKDIR /app/client
COPY client/package.json ./
RUN npm install
COPY client/ ./
COPY data/ /app/data/
RUN npm run build

# ---- этап 2: образ для запуска ----
FROM node:22-alpine
ENV NODE_ENV=production PORT=3000 DB=postgres CLIENT_DIR=/app/client/dist
WORKDIR /app
COPY server/package.json server/
RUN cd server && npm install --omit=dev
COPY server/ server/
COPY data/ data/
COPY db/ db/
COPY --from=client /app/client/dist client/dist
# запуск не от имени root
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server/src/index.js"]
