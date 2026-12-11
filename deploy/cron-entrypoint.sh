#!/bin/sh
# Menyusun crontab dari template memakai CRON_SECRET, lalu menjalankan crond.
# Rahasia tidak pernah dicetak ke log.
set -eu

if [ -z "${CRON_SECRET:-}" ]; then
  echo "CRON_SECRET belum diisi" >&2
  exit 1
fi
case "$CRON_SECRET" in
  *[!A-Za-z0-9._~+=-]*)
    echo "CRON_SECRET hanya boleh berisi huruf, angka, dan . _ ~ + = -  (pakai openssl rand -hex 32)" >&2
    exit 1
    ;;
esac

TEMPLATE="${CRONTAB_TEMPLATE:-/etc/difund/crontab}"
TARGET="${CRONTAB_TARGET:-/etc/crontabs/root}"
mkdir -p "$(dirname "$TARGET")"
sed "s|__CRON_SECRET__|${CRON_SECRET}|g" "$TEMPLATE" > "$TARGET"
chmod 600 "$TARGET"

if [ "${CRON_RENDER_ONLY:-}" = "1" ]; then exit 0; fi
exec crond -f -l 8
