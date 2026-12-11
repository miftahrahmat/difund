#!/bin/sh
# Menulis header Authorization ke berkas (mode 600), menyalin crontab, lalu menjalankan crond.
# crond mencatat seluruh baris perintah tiap job, jadi rahasia tidak boleh ada di crontab;
# curl membacanya lewat -H @berkas. Rahasia tidak pernah dicetak ke log.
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

HEADER_DIR="${HEADER_DIR:-/run/difund}"
TEMPLATE="${CRONTAB_TEMPLATE:-/etc/difund/crontab}"
TARGET="${CRONTAB_TARGET:-/etc/crontabs/root}"

umask 077
mkdir -p "$HEADER_DIR"
chmod 700 "$HEADER_DIR"
printf 'Authorization: Bearer %s\n' "$CRON_SECRET" > "$HEADER_DIR/auth-header"
chmod 600 "$HEADER_DIR/auth-header"

mkdir -p "$(dirname "$TARGET")"
cp "$TEMPLATE" "$TARGET"
chmod 600 "$TARGET"

if [ "${CRON_RENDER_ONLY:-}" = "1" ]; then exit 0; fi
exec crond -f -l 8
