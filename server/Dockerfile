# =====================================================================
# Dockerfile Backend API SI-ISMED (Express + MySQL)
# =====================================================================

FROM node:20-alpine
WORKDIR /app

# Install dependensi produksi (layer cache terpisah)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Hanya index.js yang dibutuhkan (seluruh backend ada di satu file ini)
COPY index.js ./

# .env TIDAK di-copy — konfigurasi lewat environment variables
# dari docker-compose (dotenv tidak menimpa env yang sudah ada).

EXPOSE 5000

CMD ["node", "index.js"]
