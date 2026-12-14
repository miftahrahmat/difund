#!/usr/bin/env python3
"""Waktu tiap kata per potongan narasi (untuk teks layar yang muncul kata demi kata).

Butuh faster-whisper (lihat references/suara.md bagian "Lingkungan Python").
Pakai:  python3 vo_kata.py public/v2 src/kata.json A B C ... [--prompt "istilah, khusus"]
Hasil: {"A": [["Ini", 0.0, 0.2], ...], ...}. Whisper kadang memecah "Al-Qur'an" jadi
"Al" "-Qur" "'an"; template menggabungkannya lagi (fungsi gabung). Bandingkan teks hasil
dengan naskah: kalau ada kata yang salah dengar, perbaiki teksnya di JSON (waktunya tetap).
"""
import argparse, json, subprocess
import numpy as np
from faster_whisper import WhisperModel

p = argparse.ArgumentParser(); p.add_argument("dir"); p.add_argument("keluar"); p.add_argument("ids", nargs="+")
p.add_argument("--prompt", default="Al-Qur'an, mushaf, mengaji, insyaAllah, pahala, wakaf, sedekah, santri.")
p.add_argument("--model", default="large-v3")
a = p.parse_args()
m = WhisperModel(a.model, device="cpu", compute_type="int8")
out = {}
for k in a.ids:
    x = np.frombuffer(subprocess.check_output(["ffmpeg", "-v", "error", "-i", f"{a.dir}/{k}.wav", "-ac", "1", "-ar", "16000",
        "-f", "f32le", "-"]), dtype=np.float32)
    segs, _ = m.transcribe(x, language="id", word_timestamps=True, initial_prompt=a.prompt)
    out[k] = [(w.word.strip(), round(w.start, 2), round(w.end, 2)) for s in segs for w in s.words]
    print(k, " ".join(f"{w}@{s}" for w, s, _ in out[k]))
json.dump(out, open(a.keluar, "w"), ensure_ascii=False)
