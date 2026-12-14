#!/usr/bin/env python3
"""Transkripsi audio/video bahasa Indonesia dengan waktu per kata.

Dipakai untuk: memeriksa narasi AI sesuai naskah, mencari titik potong, dan membaca
ucapan di klip video (misalnya potongan ceramah) sebelum dijadikan teks layar.
Pakai:  python3 stt.py file.wav|file.mp4 [--model large-v3] [--prompt "nama, istilah"]
Audio didekode dengan ffmpeg lalu dikirim sebagai array numpy: versi PyAV di lingkungan ini
tidak mendukung jalur file bawaan faster-whisper.
"""
import argparse, subprocess
import numpy as np
from faster_whisper import WhisperModel

p = argparse.ArgumentParser(); p.add_argument("file")
p.add_argument("--model", default="large-v3"); p.add_argument("--prompt", default="Al-Qur'an, mushaf, santri, wakaf, sedekah, insyaAllah.")
a = p.parse_args()
x = np.frombuffer(subprocess.check_output(["ffmpeg", "-v", "error", "-i", a.file, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"]), dtype=np.float32)
m = WhisperModel(a.model, device="cpu", compute_type="int8")
segs, _ = m.transcribe(x, language="id", word_timestamps=True, initial_prompt=a.prompt)
for s in segs:
    print(f"[{s.start:.2f}-{s.end:.2f}] {s.text}")
    print("   ", " ".join(f"{w.word.strip()}@{w.start:.2f}" for w in s.words))
