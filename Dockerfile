# Stage 1: Build
FROM node:24-slim AS builder

WORKDIR /app

# Copy dependency manifests
COPY package*.json ./
COPY tsconfig*.json ./
COPY vite.config.ts ./
COPY index.html ./

RUN npm ci

# Copy sources
COPY public/ ./public/
COPY src/ ./src/
COPY server/ ./server/

# Build client and server
RUN npm run build

# Stage 2: Production runtime
FROM node:24-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV RUN_MODE=cloud
ENV PORT=8080

COPY package*.json ./
RUN npm ci --omit=dev

# Copy compiled artifacts
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server/dist ./server/dist

EXPOSE 8080

CMD ["node", "server/dist/index.js"]
