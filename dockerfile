FROM node:24-alpine AS frontend-builder

WORKDIR /app

COPY ./client/package*.json ./

RUN npm ci

COPY ./client/ ./

RUN npm run build


FROM node:24-alpine AS backend-builder

WORKDIR /app

COPY ./server/package*.json ./

RUN npm ci

COPY ./server/ ./

RUN npm run build


FROM node:24-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY ./server/package*.json ./

RUN npm ci --omit=dev

COPY --from=backend-builder /app/dist ./

COPY --from=frontend-builder /app/dist ./public

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 5000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
