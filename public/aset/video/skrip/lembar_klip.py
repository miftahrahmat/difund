#!/usr/bin/env python3
"""Lembar kontak klip video: satu gambar per klip, berisi frame tiap beberapa detik berlabel detiknya.

Pakai:  python3 lembar_klip.py klip/a.mp4 klip/b.mov --keluar lihat [--tiap 1] [--kolom 6] [--lebar 240]
Agen tidak bisa menonton video, hanya melihat gambar. Lembar ini memperlihatkan isi klip dari detik
ke detik supaya rentang 2-4 detik yang bagus bisa dipilih, lalu dipotong dengan potong_klip.sh.

Per klip dicetak satu baris:  <nama>: <durasi> dtk, <lebar>x<tinggi> <tegak|mendatar>, suara: <ya|tidak>
(lebar dan tinggi sudah memperhitungkan rotasi ponsel). Maks 60 frame per klip; bila lebih, jarak
antarframe dinaikkan otomatis. Klip dengan isi identik dilaporkan sebagai SAMA. Klip yang tidak
terbaca dilaporkan sebagai MASALAH dan tidak menghentikan klip lain (kode keluar 1 di akhir).
"""
import argparse, hashlib, json, math, os, subprocess, sys

MAKS_FRAME = 60

p = argparse.ArgumentParser()
p.add_argument("klip", nargs="+")
p.add_argument("--keluar", required=True)
p.add_argument("--tiap", type=int, default=1, help="jarak antarframe, detik")
p.add_argument("--kolom", type=int, default=6)
p.add_argument("--lebar", type=int, default=240)
a = p.parse_args()
if a.tiap < 1 or a.kolom < 1 or a.lebar < 16:
    raise SystemExit("MASALAH: --tiap dan --kolom minimal 1, --lebar minimal 16")
os.makedirs(a.keluar, exist_ok=True)


def baca(f):
    """Kembalikan (durasi, lebar, tinggi, ada_suara) setelah rotasi, atau None bila tidak terbaca."""
    try:
        j = json.loads(subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries",
             "format=duration:stream=codec_type,width,height,duration:stream_tags=rotate:stream_side_data=rotation",
             "-of", "json", f], stderr=subprocess.DEVNULL))
        v = next(s for s in j["streams"] if s.get("codec_type") == "video")
        w, h = int(v["width"]), int(v["height"])
        rot = float((v.get("tags") or {}).get("rotate") or 0)
        for sd in v.get("side_data_list") or []:
            if "rotation" in sd:
                rot = float(sd["rotation"])
        if round(abs(rot)) % 180 == 90:
            w, h = h, w
        try:  # panjang gambar, bukan suara; format.duration hanya bila stream tidak melapor
            dur = float(v["duration"])
        except (KeyError, ValueError, TypeError):
            dur = float(j["format"]["duration"])
        return dur, w, h, any(s.get("codec_type") == "audio" for s in j["streams"])
    except (subprocess.CalledProcessError, StopIteration, KeyError, ValueError, TypeError, OSError):
        return None


masalah = False
md5 = {}
for f in a.klip:
    nama = os.path.basename(f)
    info = baca(f) if os.path.isfile(f) else None
    if not info or info[0] <= 0:
        print(f"MASALAH: {nama} tidak terbaca"); masalah = True; continue
    dur, w, h, suara = info
    print(f"{nama}: {dur:.1f} dtk, {w}x{h} {'tegak' if h > w else 'mendatar'}, suara: {'ya' if suara else 'tidak'}")

    with open(f, "rb") as fh:
        m = hashlib.md5()
        for blok in iter(lambda: fh.read(1 << 20), b""):
            m.update(blok)
    if m.hexdigest() in md5:
        print(f"SAMA: {md5[m.hexdigest()]} = {nama}")
    else:
        md5[m.hexdigest()] = nama

    tiap = a.tiap
    while math.floor(dur / tiap) + 1 > MAKS_FRAME:
        tiap += 1
    if tiap != a.tiap:
        print(f"catatan: tiap {tiap} dtk")
    n = math.floor(dur / tiap) + 1
    kol = min(a.kolom, n); baris = math.ceil(n / kol)
    W = a.lebar; H = round(W * h / w / 2) * 2
    out = os.path.join(a.keluar, os.path.splitext(nama)[0] + ".jpg")
    # drawtext memakai nomor frame n dikali jarak, jadi satu kali jalan cukup untuk semua label
    label = f"drawtext=text='%{{eif\\:trunc(n*{tiap})\\:d}}s':x=4:y=4:fontsize=18:fontcolor=yellow:box=1:boxcolor=black"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", f, "-an", "-vf",
        f"fps=1/{tiap}:round=up,scale={W}:{H},{label},tile={kol}x{baris}:padding=2:color=black",
        "-frames:v", "1", "-q:v", "3", out])
    if r.returncode != 0 or not os.path.isfile(out):
        print(f"MASALAH: {nama} gagal dibuat lembarnya"); masalah = True
sys.exit(1 if masalah else 0)
