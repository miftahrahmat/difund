#!/usr/bin/env python3
"""Lembar kontak satu folder foto (atau hasil potongan 9:16), tiap foto diberi label nama file.

Pakai:  python3 lembar_foto.py raw look/foto.jpg [--kolom 6] [--lebar 320]
Foto mendatar dan tegak sama-sama muat (dipadatkan ke kotak lebar x lebar*1.78 untuk potongan
9:16, atau lebar x lebar*0.75 untuk foto mendatar; dipilih otomatis dari foto pertama).
Lebih dari 36 foto dipecah menjadi beberapa lembar: foto_0.jpg, foto_1.jpg, …
"""
import argparse, glob, os, subprocess

p = argparse.ArgumentParser(); p.add_argument("folder"); p.add_argument("keluar")
p.add_argument("--kolom", type=int, default=6); p.add_argument("--lebar", type=int, default=320)
a = p.parse_args()
fs = sorted(f for f in glob.glob(os.path.join(a.folder, "*")) if f.lower().endswith((".jpg", ".jpeg", ".png", ".webp")))
if not fs: raise SystemExit("tidak ada foto di " + a.folder)
w0, h0 = map(int, subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=width,height",
    "-of", "csv=p=0", fs[0]]).decode().split(",")[:2])
W = a.lebar; H = round(W * 16 / 9) if h0 > w0 else round(W * 3 / 4)
akar, ext = os.path.splitext(a.keluar)
for n, i0 in enumerate(range(0, len(fs), 36)):
    grup = fs[i0:i0 + 36]; k = min(a.kolom, len(grup))
    ins, fl = [], []
    for i, f in enumerate(grup):
        ins += ["-i", f]
        nama = os.path.basename(f).replace("'", "").replace(":", "")
        fl.append(f"[{i}]scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2,"
                  f"drawtext=text='{nama}':x=4:y=4:fontsize=18:fontcolor=yellow:box=1:boxcolor=black[v{i}]")
    lay = "|".join(f"{(i % k) * W}_{(i // k) * H}" for i in range(len(grup)))
    out = a.keluar if len(fs) <= 36 else f"{akar}_{n}{ext}"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *ins, "-filter_complex",
        ";".join(fl) + ";" + "".join(f"[v{i}]" for i in range(len(grup))) + f"xstack=inputs={len(grup)}:layout={lay}:fill=black",
        "-frames:v", "1", "-q:v", "3", out], check=True)
    print(out, len(grup), "foto")
