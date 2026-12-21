#!/usr/bin/env bash
# Potong satu rentang klip lapangan jadi adegan siap pakai: 1080x1920, 30 fps, H.264, tanpa suara.
# Pakai:  bash potong_klip.sh <klip-asli> <mulai-detik> <durasi-detik> <keluar.mp4> [fokus-x-persen]
# fokus-x-persen (0-100, bawaan 50) = titik tengah horizontal potongan pada klip mendatar.
# Suara asli klip (bila ada) disimpan terpisah: <keluar>.wav (PCM 16-bit 48 kHz stereo), rentang sama.
# Baris sukses menyebut durasi video yang benar-benar tertulis (harus ≥ durasi adegan di ADEGAN).
# Rotasi ponsel diikuti otomatis. Rentang melewati akhir klip atau angka tidak sah: MASALAH, tanpa berkas keluar.
set -euo pipefail

if [ "$#" -lt 4 ] || [ "$#" -gt 5 ]; then
  echo "MASALAH: pakai  bash potong_klip.sh <klip-asli> <mulai-detik> <durasi-detik> <keluar.mp4> [fokus-x-persen]"; exit 1
fi
src="$1"; mulai="$2"; dur="$3"; out="$4"; fokus="${5:-50}"

angka() { [[ "$1" =~ ^[0-9]+(\.[0-9]+)?$ ]]; }
[ -f "$src" ] || { echo "MASALAH: klip $src tidak ada"; exit 1; }
angka "$mulai" || { echo "MASALAH: mulai-detik '$mulai' bukan angka"; exit 1; }
angka "$dur" || { echo "MASALAH: durasi-detik '$dur' bukan angka"; exit 1; }
angka "$fokus" || { echo "MASALAH: fokus-x-persen '$fokus' bukan angka"; exit 1; }
[[ "$out" == *.mp4 ]] || { echo "MASALAH: berkas keluar harus berakhiran .mp4"; exit 1; }
python3 -c "import sys; sys.exit(0 if float('$dur') > 0 and float('$fokus') <= 100 else 1)" \
  || { echo "MASALAH: durasi harus > 0 dan fokus 0-100"; exit 1; }

# Panjang video (bukan suara): suara yang lebih panjang dari gambar tidak boleh mengesahkan rentang.
klip_dur=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 "$src" 2>/dev/null | head -n1 || true)
angka "${klip_dur:-x}" || klip_dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$src" 2>/dev/null || true)
angka "${klip_dur:-x}" || { echo "MASALAH: $src tidak terbaca"; exit 1; }
python3 -c "import sys; sys.exit(0 if float('$mulai') + float('$dur') <= float('$klip_dur') + 0.05 else 1)" \
  || { echo "MASALAH: $mulai + $dur dtk melewati akhir klip (durasi $klip_dur dtk)"; exit 1; }
ada_suara=$(ffprobe -v error -select_streams a -show_entries stream=codec_type -of csv=p=0 "$src" 2>/dev/null | head -n1 || true)

mkdir -p "$(dirname "$out")"
tmp="${out%.mp4}.tmp.mp4"; wav="${out%.mp4}.wav"; tmpwav="${out%.mp4}.tmp.wav"
trap 'rm -f "$tmp" "$tmpwav"' EXIT

# Skala menutup bidang lalu potong 1080x1920; x = titik fokus dikurangi setengah lebar, dijepit ke tepi.
vf="scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:x='max(0,min(iw-1080,iw*${fokus}/100-540))':y='(ih-1920)/2',fps=30,setsar=1"
ffmpeg -hide_banner -loglevel error -y -ss "$mulai" -t "$dur" -i "$src" -an -vf "$vf" \
  -c:v libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart -f mp4 "$tmp"
if [ -n "$ada_suara" ]; then
  ffmpeg -hide_banner -loglevel error -y -ss "$mulai" -t "$dur" -i "$src" -vn -ac 2 -ar 48000 -c:a pcm_s16le -f wav "$tmpwav"
fi

# Keluaran harus sepanjang yang diminta (galat diam-diam menghasilkan mp4 tanpa bingkai).
hasil_dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$tmp" 2>/dev/null || true)
angka "${hasil_dur:-x}" && python3 -c "import sys; sys.exit(0 if float('$hasil_dur') >= float('$dur') - 0.05 else 1)" \
  || { echo "MASALAH: keluaran hanya ${hasil_dur:-0} dtk dari $dur dtk yang diminta; tidak ada berkas ditulis"; exit 1; }

# Semua berkas sementara sudah jadi; baru dipindah bersamaan (WAV lama yang basi dibuang bila klip tanpa suara).
if [ -n "$ada_suara" ]; then
  mv "$tmpwav" "$wav"; mv "$tmp" "$out"
  echo "$out + $wav (video $hasil_dur dtk)"
else
  rm -f "$wav"; mv "$tmp" "$out"
  echo "$out (tanpa suara, video $hasil_dur dtk)"
fi
