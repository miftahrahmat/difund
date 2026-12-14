# Naskah dan rangka waktu

## Busur cerita (yang terbukti diterima)

Jalur agen Difund: durasi bawaan 30 dtk (sekitar 50 dtk hanya bila brief memintanya).
Jalur 1 (sesi Claude Code): durasi total 45–50 dtk untuk Reels/Feed. Versi 30 dtk untuk Story
dan tes biaya: buang jeda rasa dan perpendek bagian masalah, jangan buang cliffhanger dan ajakan.

Jalur agen Difund, versi 30 dtk: buat naskah 30 dtk sendiri dari storyboard (pertahankan A, C,
D, E, F, H, J + penutup), lalu
satu panggilan Speko baru, `vo_potong.py --jeda 0.3`, waktu kata dengan `vo_kata_speko.py`
(`suara.md` langkah 4–7). Resep di bawah hanya untuk Jalur 1: Whisper (`vo_kata.py`) tidak
tersedia di lingkungan agen, dan agen tidak punya rekaman narasi versi panjang.

**Resep versi 30 dtk (Jalur 1, sesi Claude Code; sudah dibuat untuk Tebar Qur'an):** pakai
rekaman narasi yang sama (tidak perlu panggilan Speko baru), potong ulang dengan
`vo_potong.py --jeda 0.3`, lalu jalankan
`vo_kata.py` lagi untuk potongan baru. Simpan potongannya di `public/v2/30/`, dan buat komposisi
terpisah dari salinan template. Yang dipertahankan: hook (A), satu kalimat masalah + ketabahan (C),
cliffhanger (D, 2,6 dtk), jawaban (E, F), ajakan pribadi "… dari Anda" (H), kalimat penutup yang
memohon (J), penutup 2,3 dtk. Yang dibuang: detail masalah kedua (B), jeda rasa, "masih banyak
yang menunggu" (G), dan "pahala yang terus mengalir" (I). Hasilnya 30,0 dtk.
Di penutup yang pendek, musik dinaikkan (×1,9) dan dipudarkan 0,8 dtk saja. Kalau tidak, kartu
penutup terdengar jauh lebih pelan dari narasi.

| Bagian | Durasi | Isi | Kenapa |
|---|---|---|---|
| **Hook** | 0–7 dtk | Close-up benda/kondisi yang paling menyentak, kamera mundur memperlihatkan orangnya. Teks besar sudah tampil di **frame pertama**, tidak menunggu suara. | 50–60% penonton pergi di 3 detik pertama, dan 80% menonton tanpa suara. Kalimat yang membantah dugaan ("Ini bukan buku bekas.") membuat orang berhenti menggulir. |
| **Masalah** | ±10 dtk | 2–3 foto dengan grading dingin/redup. Detail konkret yang bisa dibayangkan (sampul rapuh, halaman lepas, ayat tak terbaca), lalu ketabahan penerima ("Tapi mereka… tetap mengaji."). | Detail konkret menimbulkan empati; ketabahan menimbulkan hormat, bukan iba yang merendahkan. |
| **Cliffhanger** | ±3 dtk | Layar perlahan gelap, satu kalimat menggantung ("Sampai suatu hari…"), musik sedih memudar, suara tarikan napas. | Lingkaran terbuka membuat penonton bertahan menunggu jawabannya. |
| **Jawaban** | ±4 dtk | Kilatan putih, orang **yang sama** dengan bantuan baru, lalu senyum. Grading hangat, musik pindah ke bagian yang lebih megah. | Kontras sebelum/sesudah adalah inti rasa. Orang yang sama = jujur. |
| **Jeda rasa** | 2–3 dtk | Tanpa narasi, musik naik, kamera menyusuri kebahagiaan. | Memberi waktu penonton merasakan, bukan langsung dijejali ajakan. |
| **Ajakan** | ±20 dtk | Perluas ke yang masih menunggu, peran penonton ("Satu mushaf dari Anda…"), pahala yang terus mengalir, lalu kalimat penutup yang memohon di atas foto subjek pembuka. Tombol ajakan berdenyut muncul ±1 dtk setelah kalimat ajakan pribadi ("… dari Anda") dimulai. | Penonton diberi peran pribadi dan alasan spiritual; foto subjek pembuka membuat video tersambung saat berulang (loop). |
| **Penutup** | ±3 dtk | Dalil singkat (Arab + terjemahan + sumber), satu kalimat ajakan besar, tombol "Donasi Sekarang". Logo kecil tetap di kiri atas. | Penegasan nilai + satu ajakan yang jelas. |

Kalau program tidak punya foto sebelum/sesudah dengan orang yang sama, ubah jawaban menjadi
"inilah yang terjadi saat bantuan tiba" dengan foto penyaluran asli. Jangan memasangkan foto
orang berbeda seolah-olah satu cerita.

## Menulis narasi

- 10–12 baris pendek, ±75–100 kata untuk 50 dtk.
- Potongan (A, B, C, …) = satuan suara yang ditempelkan ke satu adegan. Biasanya satu baris =
  satu potongan; dua baris pendek yang jatuh di satu foto boleh digabung jadi satu potongan.
  Di Tebar Qur'an 12 baris menjadi 10 potongan: baris 1–2 (A, hook) dan baris 4–5 (C) digabung.
- Kalimat pendek, kata sehari-hari, ritme bertahap. Pakai "…" di tempat yang perlu jeda emosi;
  Speko menghormati elipsis dan baris kosong sebagai jeda.
- Sapaan penonton: **"Anda"**. Hindari "kamu" (terlalu santai untuk wakaf/sedekah) dan "kita"
  di kalimat ajakan (melemahkan rasa tanggung jawab pribadi).
- Tanpa angka yang tak bisa dibuktikan, tanpa nama daerah bila lokasi foto belum pasti,
  tanpa harga per paket kecuali pengguna memberikannya.
- Istilah agama ditulis dengan ejaan yang dibaca benar oleh TTS: "Al-Qur'an", "insyaAllah".
- Contoh lengkap (Tebar Qur'an):

```
Ini bukan buku bekas.
Ini Al-Qur'an... yang mereka baca, setiap hari.
Sampulnya rapuh. Halamannya lepas... satu per satu.
Ada ayat yang sudah tak terbaca lagi.
Tapi mereka... tetap mengaji.
Sampai suatu hari...
Mushaf baru itu tiba.
Lihat senyum mereka.
Tapi di pelosok negeri, masih banyak yang menunggu giliran.
Satu mushaf dari Anda, akan dibaca bertahun-tahun.
Dan insyaAllah, setiap hurufnya... menjadi pahala yang terus mengalir.
Jangan biarkan mushaf lusuh ini... menjadi satu-satunya Al-Qur'an mereka.
```

## Teks layar

- Teks layar = kata-kata narasi itu sendiri, muncul kata demi kata (lihat `sop/visual.md`).
  Kata kunci emosi masuk ke set `TEKAN` agar tetap emas setelah diucapkan
  (contoh: rapuh, lepas, terbaca, tetap, mengaji, baru, senyum, menunggu, Anda, pahala, satu-satunya).
  Tulis di kode persis seperti di `kata.json`, termasuk tanda baca yang menempel ("rapuh,").
- Hook, cliffhanger dan kalimat jawaban memakai gaya "besar" (serif miring); sisanya gaya caption.

## Variasi hook untuk diuji

Tulis 5 variasi di dokumen copy. Default: hanya teks (pembuka teks iklan + kalimat hook yang
bisa dipakai bila pengguna minta video variasi). Video variasi dibuat hanya bila pengguna
memintanya: ganti potongan narasi A dan teks hook saja, sisanya sama, agar hasil uji bisa
dibandingkan. Pola yang bisa dipakai: membantah dugaan, mengajak menghitung/mengamati, detail
yang sangat spesifik, pertanyaan reflektif ke penonton, kalimat penerima. Ukur dengan tayangan
3 detik, rata-rata durasi tonton dan biaya per donasi, bukan likes.

## Teks iklan Meta

Teks utama: buka dengan hook yang sama dengan video, 2–3 paragraf cerita, satu kalimat
penggunaan dana (hanya yang diketahui dari dokumen program), dalil, ajakan + 👇.
Judul: kalimat ajakan emosional (≤ 40 karakter bila bisa). Deskripsi: nama program singkat.
Tombol: "Donasi Sekarang". Lihat `sop/contoh-copy-iklan.md`.
