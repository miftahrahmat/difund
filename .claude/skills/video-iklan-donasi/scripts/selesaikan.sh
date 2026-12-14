#!/usr/bin/env bash
# Normalisasi suara master lalu cetak laporan cek kualitas.
# Pakai:  bash selesaikan.sh raw.mp4 Final.mp4 [rentang "3 6" "23.4 26" ...]
# - loudnorm -14 LUFS, true peak -1,5 dBFS (standar Reels/Feed). Video tidak di-encode ulang.
# - Laporan: durasi, loudness total + puncak, loudness per rentang (bandingkan bagian
#   narasi, jeda musik, dan penutup: selisih > 3 LU berarti ada bagian yang terlalu keras/pelan),
#   dan waktu pergantian adegan (harus sama dengan rangka waktu; potongan tak terduga = bug).
set -euo pipefail
in="$1"; out="$2"; shift 2
ffmpeg -y -hide_banner -loglevel error -i "$in" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000" -c:a aac -b:a 192k "$out"
echo "durasi: $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out") dtk"
ffmpeg -hide_banner -i "$out" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | sed 's/^ */total /'
for r in "$@"; do set -- $r
  echo -n "rentang $1-$2: "; ffmpeg -hide_banner -ss "$1" -to "$2" -i "$out" -af ebur128 -vn -f null - 2>&1 | grep "I:" | tail -1 | xargs
done
echo -n "pergantian adegan: "
ffmpeg -hide_banner -i "$out" -vf "select='gt(scene,0.3)',showinfo" -an -f null - 2>&1 | grep -o "pts_time:[0-9.]*" | cut -d: -f2 | tr '\n' ' '; echo
