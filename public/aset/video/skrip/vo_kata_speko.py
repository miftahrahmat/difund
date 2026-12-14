#!/usr/bin/env python3
"""Waktu tiap kata per potongan narasi dari transkripsi Speko (pengganti vo_kata.py di jalur agen).

Pakai:  python3 vo_kata_speko.py kata-asli.json public/v2/peta.json naskah.json src/kata.json
        python3 vo_kata_speko.py --uji      (assert bawaan pada data sintetis)

- kata-asli.json: hasil audio_transcribe (synthesis_id, word_timestamps: true) atas narasi penuh,
  berisi words[{text, start_ms, end_ms}] dalam waktu vo_full.wav;
- peta.json: tulisan vo_potong.py, {"A": {"tempo": 1.06, "ruas": [[srcAwal, srcAkhir, dstAwal], ...]}};
- naskah.json: {"A": "teks naskah potongan A", ...}, urut seperti di narasi.
Waktu kata dipetakan ke potongan: (dstAwal + (t - srcAwal)) / tempo; waktu di dalam jeda yang
dibuang dijepit ke batas ruas. Teks diambil dari naskah (kata naskah disejajarkan dengan kata
Speko tanpa melihat tanda baca dan kapital), jadi ejaan di layar mengikuti naskah. Kata naskah
tanpa pasangan dicetak sebagai MASALAH dan diberi waktu interpolasi; kata yang terdengar beda
tetapi mirip dicetak sebagai "cek". Hasil sama bentuknya dengan vo_kata.py:
{"A": [["Ini", 0.0, 0.2], ...], ...}.
"""
import json, re, sys
from difflib import SequenceMatcher

MIRIP = 0.5  # kemiripan minimal agar kata yang terdengar beda tetap dipasangkan
TEPI = 0.2  # dtk: kata Speko boleh mulai sedikit sebelum awal potongan (waktu Speko dibulatkan 0,1 dtk)


def normal(w):
    return re.sub(r"[\W_]+", "", w.lower())


def cari_words(d):
    """Daftar words[{text, start_ms, end_ms}] di mana pun letaknya dalam hasil Speko."""
    if isinstance(d, list):
        if d and all(isinstance(x, dict) and "start_ms" in x for x in d):
            return d
        for x in d:
            r = cari_words(x)
            if r is not None: return r
    elif isinstance(d, dict):
        if "words" in d and isinstance(d["words"], list):
            return d["words"]
        for v in d.values():
            r = cari_words(v)
            if r is not None: return r
    return None


def token_naskah(teks):
    """Kata naskah apa adanya (tanda baca menempel). Tanda baca yang berdiri sendiri ikut kata sebelumnya."""
    out = []
    for w in teks.split():
        if normal(w) or not out: out.append(w)
        else: out[-1] += w
    return [w for w in out if normal(w)]


def ke_potongan(t, p):
    """Detik di narasi penuh -> detik di potongan (setelah atempo)."""
    ruas = p["ruas"]
    if t <= ruas[0][0]: return ruas[0][2] / p["tempo"]
    for s0, s1, d0 in ruas:
        if t <= s1: return (d0 + max(0.0, t - s0)) / p["tempo"]  # t sebelum s0 = di jeda yang dibuang
    s0, s1, d0 = ruas[-1]
    return (d0 + s1 - s0) / p["tempo"]


def sejajarkan(a, b, boleh=lambda i, j: True):
    """Penyejajaran kata a (naskah) dengan b (Speko), keduanya sudah dinormalkan.

    boleh(i, j): kata naskah i boleh dipasangkan dengan kata Speko j (dipakai untuk membatasi
    pasangan ke rentang waktu potongannya, supaya kata yang terulang di adegan yang tidak dipakai
    tidak terambil).

    Langkah: 1:1 (sama atau mirip), 1:2 dan 2:1 (kata yang ditulis digabung/dipisah, mis.
    "insyaAllah" vs "insya Allah"), atau lewati satu kata. Hasil: {indeks a: (j_awal, j_akhir, ke, dari)}, dengan
    ke/dari = urutan kata a di antara kata naskah yang berbagi kata Speko yang sama.
    """
    n, m, INF = len(a), len(b), float("inf")
    biaya = [[INF] * (m + 1) for _ in range(n + 1)]
    asal = [[None] * (m + 1) for _ in range(n + 1)]
    biaya[0][0] = 0.0
    for i in range(n + 1):
        for j in range(m + 1):
            c = biaya[i][j]
            if c == INF: continue
            langkah = [(1, 0, 1.0), (0, 1, 1.0)]
            if i < n and j < m:
                r = 1.0 if a[i] == b[j] else SequenceMatcher(None, a[i], b[j]).ratio()
                if r >= MIRIP and boleh(i, j): langkah.append((1, 1, 2 * (1 - r)))
            if i < n and j + 1 < m and a[i] == b[j] + b[j + 1] and boleh(i, j) and boleh(i, j + 1):
                langkah.append((1, 2, 0.0))
            if i + 1 < n and j < m and a[i] + a[i + 1] == b[j] and boleh(i, j) and boleh(i + 1, j):
                langkah.append((2, 1, 0.0))
            for di, dj, k in langkah:
                if i + di <= n and j + dj <= m and c + k < biaya[i + di][j + dj]:
                    biaya[i + di][j + dj] = c + k; asal[i + di][j + dj] = (di, dj)
    pasang, i, j = {}, n, m
    while i or j:
        di, dj = asal[i][j]
        if di and dj:
            for x in range(i - di, i): pasang[x] = (j - dj, j - 1, x - (i - di), di)
        i, j = i - di, j - dj
    return pasang


def buat_kata(kata_asli, peta, naskah):
    words = cari_words(kata_asli)
    if words is None: sys.exit("words[{text, start_ms, end_ms}] tidak ditemukan di kata-asli.json")
    b = [(normal(w["text"]), w["text"], w["start_ms"] / 1000, w["end_ms"] / 1000) for w in words]
    b = [w for w in b if w[0]]
    a = [(k, w) for k in naskah for w in token_naskah(naskah[k])]
    for k in naskah:
        if k not in peta: sys.exit(f"potongan {k} tidak ada di peta.json")
    # kata Speko hanya boleh dipasangkan dengan kata naskah dari potongan yang rentangnya memuat awal kata itu
    rentang = {k: (peta[k]["ruas"][0][0] - TEPI, peta[k]["ruas"][-1][1]) for k in naskah}
    boleh = lambda i, j: rentang[a[i][0]][0] <= b[j][2] < rentang[a[i][0]][1]
    pasang = sejajarkan([normal(w) for _, w in a], [w[0] for w in b], boleh)
    out, masalah = {}, []
    for k in naskah:
        p = peta[k]
        akhir = ke_potongan(float("inf"), p)
        idx = [i for i, (kk, _) in enumerate(a) if kk == k]
        baris = []
        for i in idx:
            w = a[i][1]
            if i not in pasang:
                baris.append([w, None, None])
                masalah.append(f'MASALAH: kata "{w}" di {k} tidak cocok')
                continue
            j0, j1, ke, dari = pasang[i]
            s, e = ke_potongan(b[j0][2], p), ke_potongan(b[j1][3], p)
            if dari > 1:  # dua kata naskah berbagi satu kata Speko: bagi rata
                s, e = s + (e - s) * ke / dari, s + (e - s) * (ke + 1) / dari
            if normal(w) != "".join(x[0] for x in b[j0:j1 + 1]):
                print(f'cek: "{w}" di {k} terdengar "{" ".join(x[1] for x in b[j0:j1 + 1])}"')
            baris.append([w, s, e])
        # kata tanpa pasangan: waktu dibagi rata di antara kata berpasangan di kiri dan kanannya
        x = 0
        while x < len(baris):
            if baris[x][1] is not None: x += 1; continue
            y = x
            while y < len(baris) and baris[y][1] is None: y += 1
            kiri = baris[x - 1][2] if x else 0.0
            kanan = baris[y][1] if y < len(baris) else akhir
            d = max(0.0, kanan - kiri) / (y - x)
            for z in range(x, y): baris[z][1:] = [kiri + d * (z - x), kiri + d * (z - x + 1)]
            x = y
        out[k] = [[w, round(s, 2), round(e, 2)] for w, s, e in baris]
    return out, masalah


def uji():
    peta = {
        "A": {"tempo": 1.06, "ruas": [[0.0, 1.0, 0.0], [1.5, 2.5, 1.0]]},
        "B": {"tempo": 1.06, "ruas": [[3.0, 4.0, 0.0]]},
    }
    naskah = {"A": "Ini bukan buku… bekas.", "B": "Mushaf baru itu tiba, insyaAllah."}
    asli = {"words": [
        {"text": "Ini", "start_ms": 100, "end_ms": 300},
        {"text": "bukan", "start_ms": 300, "end_ms": 600},
        {"text": "buku", "start_ms": 1200, "end_ms": 1700},  # mulai di jeda yang dibuang
        {"text": "bekas.", "start_ms": 1700, "end_ms": 2200},
        {"text": "Sampulnya", "start_ms": 2600, "end_ms": 2900},  # tidak ada di naskah
        {"text": "Musaf", "start_ms": 3100, "end_ms": 3500},  # salah dengar
        {"text": "baru", "start_ms": 3500, "end_ms": 3600},
        {"text": "tiba,", "start_ms": 3700, "end_ms": 3800},  # "itu" tidak terdengar
        {"text": "insya", "start_ms": 3800, "end_ms": 3900},
        {"text": "Allah", "start_ms": 3900, "end_ms": 4000},
    ]}
    out, masalah = buat_kata(asli, peta, naskah)
    t = lambda x: round(x / 1.06, 2)
    assert out["A"] == [["Ini", t(0.1), t(0.3)], ["bukan", t(0.3), t(0.6)],
                        ["buku…", t(1.0), t(1.2)], ["bekas.", t(1.2), t(1.7)]], out["A"]
    assert [w[0] for w in out["B"]] == ["Mushaf", "baru", "itu", "tiba,", "insyaAllah."], out["B"]
    assert out["B"][0][1:] == [t(0.1), t(0.5)], out["B"][0]
    assert out["B"][2][1:] == [t(0.6), t(0.7)], out["B"][2]  # interpolasi di antara "baru" dan "tiba,"
    assert out["B"][4][1:] == [t(0.8), t(1.0)], out["B"][4]
    assert masalah == ['MASALAH: kata "itu" di B tidak cocok'], masalah

    # Adegan yang tidak dipakai (2–4 dtk) mengulang kata potongan A: kata itu tidak boleh diambil
    # dari sana, walau sama persis.
    peta = {"A": {"tempo": 1.06, "ruas": [[0.0, 2.0, 0.0]]}, "C": {"tempo": 1.06, "ruas": [[4.0, 6.0, 0.0]]}}
    naskah = {"A": "Lihat senyum mereka.", "C": "Ada ayat lagi."}
    W = lambda x, s, e: {"text": x, "start_ms": s, "end_ms": e}
    luar = [W("Doakan", 2100, 2600), W("mereka.", 2600, 3300)]
    akhir_c = [W("Ada", 4100, 4400), W("ayat", 4400, 4800), W("lagi.", 4800, 5200)]
    asli = {"words": [W("Lihat", 0, 500), W("senyum", 500, 1000), W("mereka.", 1000, 1600)] + luar + akhir_c}
    out, masalah = buat_kata(asli, peta, naskah)
    assert out["A"][2] == ["mereka.", t(1.0), t(1.6)], out["A"]
    assert masalah == [], masalah
    # "mereka" di A tidak terdengar: yang di adegan lain tidak dipakai, jadi MASALAH + interpolasi
    asli = {"words": [W("Lihat", 0, 500), W("senyum", 500, 1000)] + luar + akhir_c}
    out, masalah = buat_kata(asli, peta, naskah)
    assert out["A"][2] == ["mereka.", t(1.0), t(2.0)], out["A"]
    assert masalah == ['MASALAH: kata "mereka." di A tidak cocok'], masalah
    print("OK")


if __name__ == "__main__":
    if sys.argv[1:] == ["--uji"]:
        uji(); sys.exit()
    if len(sys.argv) != 5: sys.exit(__doc__)
    kata_asli, peta, naskah = (json.load(open(f, encoding="utf-8")) for f in sys.argv[1:4])
    out, masalah = buat_kata(kata_asli, peta, naskah)
    for k, v in out.items(): print(k, " ".join(f"{w}@{s}" for w, s, _ in v))
    for m in masalah: print(m)
    json.dump(out, open(sys.argv[4], "w", encoding="utf-8"), ensure_ascii=False)
