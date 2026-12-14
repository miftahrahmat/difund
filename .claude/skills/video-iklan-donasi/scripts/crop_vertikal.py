#!/usr/bin/env python3
"""Potong foto lapangan menjadi 9:16 (1080x1920) dengan titik tengah pilihan.

Pakai:  python3 crop_vertikal.py foto.jpg keluar.jpg --cx 0.4 [--cy 0.5] [--lebar 1.0] [--tinggi 2100]
  --cx/--cy : titik tengah potongan (0..1 dari lebar/tinggi foto asli). Pilih agar wajah
              dan mushaf/benda utama masuk.
  --lebar   : >1 menyimpan area lebih lebar dari 9:16 (mis. 1.6) untuk adegan yang kameranya
              digeser (pan) atau di-zoom dari close-up.
  --tinggi  : tinggi piksel hasil (default 2100: sedikit di atas 1920 agar Ken Burns tetap tajam).
Ukuran asli dibaca dengan ffprobe (foto 5328x4000 dan 4032x3024 sudah diuji). Foto ponsel yang
berotasi EXIF diberi peringatan; selalu lihat hasil potongan dengan lembar_foto.py.
"""
import argparse, json, subprocess

p = argparse.ArgumentParser()
p.add_argument("masuk"); p.add_argument("keluar")
p.add_argument("--cx", type=float, default=0.5); p.add_argument("--cy", type=float, default=0.5)
p.add_argument("--lebar", type=float, default=1.0); p.add_argument("--tinggi", type=int, default=2100)
a = p.parse_args()

info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height:stream_side_data=rotation", "-of", "json", a.masuk]))
s = info["streams"][0]; W, H = s["width"], s["height"]
rot = [d.get("rotation") for d in s.get("side_data_list", []) if "rotation" in d]
if rot and int(rot[0]) % 180:
    print(f"PERINGATAN: {a.masuk} berotasi EXIF {rot[0]}°. Putar dulu (ffmpeg -i x.jpg y.jpg) lalu ulangi, "
          "dan lihat hasil potongannya.")
ch = H
cw = min(W, round(H * 9 / 16 * a.lebar))
if cw == W and W / H < 9 / 16:  # foto potret yang lebih sempit dari 9:16
    cw, ch = W, min(H, round(W * 16 / 9))
x = min(max(0, round(a.cx * W - cw / 2)), W - cw)
y = min(max(0, round(a.cy * H - ch / 2)), H - ch)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.masuk, "-vf",
    f"crop={cw}:{ch}:{x}:{y},scale=-2:{a.tinggi}", "-q:v", "3", a.keluar], check=True)
print(f"{a.masuk} {W}x{H} -> crop {cw}x{ch}+{x}+{y} -> {a.keluar}")
