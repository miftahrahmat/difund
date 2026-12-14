# Build context = akar repo:  docker build -f deploy/Dockerfile .
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS run
RUN apk add --no-cache tzdata
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    TZ=Asia/Jakarta \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app
RUN addgroup -S difund && adduser -S difund -G difund \
 && mkdir -p /data && chown difund:difund /data && chmod 700 /data
COPY --from=build --chown=difund:difund /app/.next/standalone ./
COPY --from=build --chown=difund:difund /app/.next/static ./.next/static
# Berkas statis publik (mis. /aset/logo-amalsholeh.png); mode standalone tidak menyalinnya sendiri
COPY --from=build --chown=difund:difund /app/public ./public
# Backsound berlisensi untuk rute agen (dibaca dari process.cwd()/aset-agen)
COPY --from=build --chown=difund:difund /app/aset-agen ./aset-agen
# Pemicu tarikan harian untuk Scheduled Task Coolify (lihat docs/coolify.md)
COPY --chown=difund:difund deploy/jobs/harian.mjs ./jobs/harian.mjs
USER difund
EXPOSE 3000
CMD ["node", "server.js"]
