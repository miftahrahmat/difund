#!/usr/bin/env python3
"""Potong narasi penuh menjadi satu file per baris naskah, rapatkan jeda, lalu rapikan suaranya.

Pakai:  python3 vo_potong.py vo/vo_full.wav potongan.json public/v2 [--tempo 1.06] [--jeda 0.42]
potongan.json: {"A": [0, 7.18], "B": [8.16, 12.99], ...}  (detik di vo_full.wav)

Tiap potongan:
- jeda di dalam kalimat dipendekkan maks --jeda dtk (default 0,42; baris pertama dan terakhir
  +0,08 karena memang butuh napas), jeda di ujung dipangkas jadi 0,08 dtk. Untuk versi pendek
  (30 dtk) pakai --jeda 0.3: jeda tetap terasa, hemat ±1 dtk;
- atempo (default 1.06: Aoede cenderung lambat; 1.04-1.08 masih terdengar wajar),
  highpass 70 Hz, kompresor ringan, loudnorm -16 LUFS, 48 kHz.
Menulis <outdir>/<ID>.wav, <outdir>/durasi.json (durasi tiap potongan, dipakai di VO_DUR) dan
<outdir>/peta.json untuk vo_kata_speko.py: {"A": {"tempo": 1.06, "ruas": [[srcAwal, srcAkhir, dstAwal], ...]}}.
Tiap ruas = bagian audio yang tersisa setelah jeda dirapatkan: src = detik di vo_full.wav,
dst = detik di potongan sebelum atempo.
"""
import argparse, json, subprocess
import numpy as np, soundfile as sf

p = argparse.ArgumentParser()
p.add_argument("wav"); p.add_argument("potongan"); p.add_argument("outdir")
p.add_argument("--tempo", type=float, default=1.06)
p.add_argument("--jeda", type=float, default=0.42)
a = p.parse_args()
y, sr = sf.read(a.wav)
if y.ndim > 1: y = y.mean(axis=1)
cuts = json.load(open(a.potongan))
ids = list(cuts)

def rapatkan(x, maxsil):
    """Hasil: (audio, ruas), ruas = [[sampel awal di x, sampel akhir di x, sampel awal di hasil], ...]."""
    w = int(sr * 0.02); e = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same")); sil = e < 10 ** (-40 / 20)
    out = []; ruas = []; pos = 0; i = 0; n = len(x)
    while i < n:
        j = i
        while j < n and sil[j] == sil[i]: j += 1
        if sil[i]:
            L = j - i
            keep = min(L, int(maxsil * sr)) if (i > 0 and j < n) else min(L, int(0.08 * sr))
            seg = x[i:i + keep].copy()
            f = min(len(seg) // 2, int(0.03 * sr))
            if keep < L and f > 0: seg[-f:] *= np.linspace(1, 0, f)
            out.append(seg)
        else:
            keep = j - i
            out.append(x[i:j])
        if keep:
            if ruas and ruas[-1][1] == i: ruas[-1][1] = i + keep
            else: ruas.append([i, i + keep, pos])
            pos += keep
        i = j
    return np.concatenate(out), ruas

info = {}; peta = {}
for k, (s, e) in cuts.items():
    s0 = int(s * sr)
    x, ruas = rapatkan(y[s0:int(e * sr)], a.jeda + 0.08 if k in (ids[0], ids[-1]) else a.jeda)
    peta[k] = {"tempo": a.tempo, "ruas": [[round((s0 + i) / sr, 4), round((s0 + j) / sr, 4), round(d / sr, 4)] for i, j, d in ruas]}
    tmp = f"{a.outdir}/{k}_raw.wav"; sf.write(tmp, x, sr)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp, "-af",
        f"atempo={a.tempo},highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=5:release=120,loudnorm=I=-16:TP=-1.5:LRA=7",
        "-ar", "48000", f"{a.outdir}/{k}.wav"], check=True)
    subprocess.run(["rm", "-f", tmp])
    info[k] = round(float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "csv=p=0", f"{a.outdir}/{k}.wav"])), 3)
json.dump(info, open(f"{a.outdir}/durasi.json", "w"))
json.dump(peta, open(f"{a.outdir}/peta.json", "w"))
print(info, "total", round(sum(info.values()), 2))
