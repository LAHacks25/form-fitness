# frontend/Dockerfile — node:22-alpine build → nginx:stable-alpine runtime

# ─── Stage 1: Vite build ───────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files first — npm ci layer is cached until package*.json changes
COPY package*.json ./
RUN npm ci --prefer-offline

# Copy source and build
COPY . .
RUN npm run build
# Output: /app/dist/

# ─── Stage 2: nginx runtime ────────────────────────────────────────────────
FROM nginx:stable-alpine

# Copy Vite build output to nginx html directory
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx config (replaces the default.conf)
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://localhost:80/ || exit 1
