#!/usr/bin/env python3
"""Buat dua aset efek buatan sendiri (bebas lisensi) ke folder public/v2:
- grain.png    : tekstur noise 512x512 untuk lapisan grain film (opacity ~0.07, blend overlay).
- transisi.wav : tarikan napas (riser 1,2 dtk) + hentakan lembut 48 Hz, untuk detik sebelum
                 momen jawaban ("Mushaf baru itu tiba"). Taruh mulai 1,2 dtk sebelum adegan itu.
Pakai:  python3 buat_efek.py public/v2
"""
import subprocess, sys
import numpy as np, soundfile as sf

d = sys.argv[1]
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=512x512",
    "-vf", "noise=alls=60:allf=u", "-frames:v", "1", f"{d}/grain.png"], check=True)

sr = 48000
t1 = np.arange(int(1.2 * sr)) / sr
rng = np.random.default_rng(7)
riser = rng.standard_normal(len(t1)) * (t1 / 1.2) ** 2.2
# saring kasar: rata-rata bergerak makin pendek -> makin terang menjelang puncak
out = np.zeros_like(riser); w0 = 400
for i in range(0, len(riser), 480):
    w = max(8, int(w0 * (1 - t1[i] / 1.2)))
    seg = riser[max(0, i - w):i + 480]
    out[i:i + 480] = np.convolve(seg, np.ones(w) / w, "same")[-len(out[i:i + 480]):]
t2 = np.arange(int(2.5 * sr)) / sr
impact = np.sin(2 * np.pi * 48 * t2) * np.exp(-t2 * 3.2) * 0.9
x = np.concatenate([out / (np.abs(out).max() + 1e-9) * 0.5, impact])
x[: int(0.05 * sr)] *= np.linspace(0, 1, int(0.05 * sr))
sf.write(f"{d}/transisi.wav", np.stack([x, x], 1).astype(np.float32), sr)
print("tulis", f"{d}/grain.png", f"{d}/transisi.wav")
