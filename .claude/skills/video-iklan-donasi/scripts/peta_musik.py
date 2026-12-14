#!/usr/bin/env python3
"""Peta kekerasan suara musik per 2 detik, untuk menemukan bagian tenang (intro piano) dan
bagian yang memuncak (swell) tanpa harus mendengarkan.

Pakai:  python3 peta_musik.py bgm.mp3
Cetak: detik, loudness jangka pendek (LUFS) dan batang. Bagian sedih ambil dari rentang yang
tenang dan stabil; bagian harapan ambil `trimBefore` di awal swell (di template Tebar Qur'an:
detik 71,2 lagu Mixkit 614).
"""
import re, subprocess, sys
log = subprocess.run(["ffmpeg", "-hide_banner", "-i", sys.argv[1], "-af", "ebur128", "-f", "null", "-"],
                     capture_output=True, text=True).stderr
rows = re.findall(r"t:\s*([\d.]+).*?S:\s*(-?[\d.]+|-inf)", log)
last = -2.0
for t, s in rows:
    t = float(t)
    if t - last >= 2.0:
        v = -70.0 if s == "-inf" else float(s)
        print(f"{t:6.1f}  {v:6.1f}  " + "#" * max(0, int((v + 45) / 1.2)))
        last = t
