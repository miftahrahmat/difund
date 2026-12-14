#!/usr/bin/env python3
"""Ambil audio dari hasil mcp__Speko__audio_synthesize yang disimpan ke file tool-results.

Hasil Speko terlalu besar untuk konteks, jadi harness menyimpannya ke file. Skrip ini mencari
JSON yang berisi audio base64 (di dalam teks yang diawali '{"url"' atau di daftar content),
menulis audionya, lalu mengubahnya ke WAV 48 kHz mono.

Pakai:  python3 vo_ambil.py <file-tool-results> vo/vo_full.wav
"""
import base64, json, re, subprocess, sys, tempfile

src, out = sys.argv[1], sys.argv[2]
raw = open(src, encoding="utf-8").read()

def kandidat(teks):
    try:
        d = json.loads(teks)
    except Exception:
        d = None
    if isinstance(d, list):
        for x in d:
            if isinstance(x, dict) and isinstance(x.get("text"), str):
                yield from kandidat(x["text"])
    elif isinstance(d, dict):
        yield d
    else:
        i = teks.find('{"url"')
        if i >= 0:
            yield from kandidat(teks[i:teks.rfind("}") + 1])

def cari_b64(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if isinstance(v, str) and len(v) > 1000 and re.fullmatch(r"[A-Za-z0-9+/=\s]+", v[:2000]):
                return v
            r = cari_b64(v)
            if r: return r
    if isinstance(o, list):
        for v in o:
            r = cari_b64(v)
            if r: return r
    return None

for d in kandidat(raw):
    b = cari_b64(d)
    if b:
        meta = {k: v for k, v in d.items() if not (isinstance(v, str) and len(v) > 300)}
        print("meta:", json.dumps(meta, ensure_ascii=False)[:600])
        with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as t:
            t.write(base64.b64decode(b))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", t.name, "-ac", "1", "-ar", "48000", out], check=True)
        print("tulis", out)
        break
else:
    sys.exit("audio base64 tidak ditemukan; buka file-nya dan cek struktur hasil Speko")
