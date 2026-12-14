#!/usr/bin/env bash
# Render beberapa frame diam lalu gabungkan jadi satu lembar kontak untuk diperiksa sekaligus.
# Pakai (dari folder proyek Remotion):  bash lembar_cek.sh <KomposisiId> <folder-keluar> 0.05 1 4 17.3 ...
# Detik dipilih di tiap momen penting: frame pertama, tengah caption, cliffhanger, jawaban,
# tombol ajakan, penutup. Hasil: <folder>/lembar.jpg (7 kolom, label detik).
set -euo pipefail
comp="$1"; dir="$2"; shift 2; mkdir -p "$dir"
for t in "$@"; do
  fr=$(python3 -c "print(round($t*30))")
  npx remotion still "$comp" "$dir/s_$t.png" --frame=$fr --browser-executable=/opt/pw-browsers/chromium --scale=0.25 >/dev/null 2>&1 || echo "GAGAL detik $t"
done
python3 - "$dir" <<'PY'
import glob, subprocess, sys
d = sys.argv[1]
fs = sorted(glob.glob(f"{d}/s_*.png"), key=lambda x: float(x.rsplit("s_", 1)[1][:-4]))
ins = sum([["-i", x] for x in fs], [])
n = len(fs)
lab = ";".join(f"[{i}]drawtext=text='{fs[i].rsplit('s_',1)[1][:-4]}s':x=4:y=4:fontsize=18:fontcolor=yellow:box=1:boxcolor=black[v{i}]" for i in range(n))
lay = "|".join(f"{(i % 7) * 270}_{(i // 7) * 480}" for i in range(n))
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *ins, "-filter_complex",
    lab + ";" + "".join(f"[v{i}]" for i in range(n)) + f"xstack=inputs={n}:layout={lay}:fill=black", f"{d}/lembar.jpg"], check=True)
print(f"{d}/lembar.jpg ({n} frame)")
PY
