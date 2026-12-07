# =====================================================================
# Dockerfile Frontend SI-ISMED (SATRIA)
# Multi-stage: build Vite -> serve dengan nginx, proxy /api -> server
# =====================================================================

# --- Stage 1: Build frontend ---
FROM node:20-alpine AS build
WORKDIR /app

# Install dependensi dulu (layer cache terpisah dari source code)
COPY package.json package-lock.json ./
RUN npm ci

# Copy source dan build (tsc -b + vite build)
COPY . .
RUN npm run build

# --- Stage 2: Serve dengan nginx ---
FROM nginx:1.27-alpine

# Konfigurasi nginx: SPA fallback + reverse proxy /api -> server:5000
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf

# Hasil build
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
