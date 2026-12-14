#!/usr/bin/env bash
# Normalisasi suara master lalu cetak laporan cek kualitas.
# Pakai:  bash selesaikan.sh raw.mp4 Final.mp4 [rentang "3 6" "23.4 26" ...]
# - loudnorm -14 LUFS, puncak ≤ -1,5 dBFS (loudnorm memakai -2 untuk ruang encode AAC).
#   Limiter tepat di -1,5 membuat hasil AAC melewati batas (-1,49 terukur); -2 memberi
#   -1,89 dBTP di uji Desember 2026 (standar Reels/Feed).
# - Video di-encode ulang ke H.264 crf 20 dengan batas 5 Mbps (bufsize 10M) dan +faststart
#   (moov di depan agar bisa diputar sambil diunduh). Hasilnya ±15-20 MB untuk 30 dtk dan
#   paling besar ±49 MB untuk 75 dtk, di bawah batas unggah Difund 50 MB.
# - Laporan: durasi, loudness total + puncak, loudness per rentang (bandingkan bagian
#   narasi, jeda musik, dan penutup: selisih > 3 LU berarti ada bagian yang terlalu keras/pelan),
#   dan waktu pergantian adegan (harus sama dengan rangka waktu; potongan tak terduga = bug).
set -euo pipefail
in="$1"; out="$2"; shift 2
ffmpeg -y -hide_banner -loglevel error -i "$in" -c:v libx264 -preset slow -crf 20 -maxrate 5M -bufsize 10M -pix_fmt yuv420p -movflags +faststart -af "loudnorm=I=-14:TP=-2:LRA=7,aresample=48000" -c:a aac -b:a 192k "$out"
echo "durasi: $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out") dtk"
ffmpeg -hide_banner -i "$out" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | sed 's/^ */total /'
for r in "$@"; do set -- $r
  echo -n "rentang $1-$2: "; ffmpeg -hide_banner -ss "$1" -to "$2" -i "$out" -af ebur128 -vn -f null - 2>&1 | grep "I:" | tail -1 | xargs
done
echo -n "pergantian adegan: "
ffmpeg -hide_banner -i "$out" -vf "select='gt(scene,0.3)',showinfo" -an -f null - 2>&1 | grep -o "pts_time:[0-9.]*" | cut -d: -f2 | tr '\n' ' '; echo
