#!/usr/bin/env python3
"""Daftar jeda (diam) di narasi penuh, untuk menentukan titik potong per kalimat.

Pakai:  python3 vo_jeda.py vo/vo_full.wav [--min 0.45] [--db -40]
Cetak tiap jeda: mulai-selesai (detik). Potong kalimat di tengah jeda, lalu cocokkan
dengan transkripsi stt.py agar tiap potongan = satu baris naskah.
"""
import argparse, re, subprocess
p = argparse.ArgumentParser(); p.add_argument("wav")
p.add_argument("--min", type=float, default=0.45); p.add_argument("--db", type=float, default=-40)
a = p.parse_args()
log = subprocess.run(["ffmpeg", "-hide_banner", "-i", a.wav, "-af", f"silencedetect=n={a.db}dB:d={a.min}", "-f", "null", "-"],
                     capture_output=True, text=True).stderr
mulai = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
akhir = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
for s, e in zip(mulai, akhir):
    print(f"{s:7.2f} - {e:7.2f}  ({e - s:.2f} dtk)  -> potong di {(s + e) / 2:.2f}")
