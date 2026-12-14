# Konten video oleh agen (Tahap 1)

Status: menunggu persetujuan pemilik (pertanyaan peninjau sudah dijawab).

Melanjutkan:
- `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md`: ruang kerja agen, tugas, persetujuan pemilik.
- `docs/superpowers/specs/2026-12-13-kampanye-dan-pemantauan-iklan-design.md`: kampanye baru. Dokumen itu sudah merancang entri `iklan` yang tidak terikat jenis materi, supaya jalur video bisa ditambah kemudian.
- Skill `.claude/skills/video-iklan-donasi/`: SOP pembuatan video iklan donasi yang dipakai di sesi Claude Code.

Aturan di dokumen-dokumen itu tetap berlaku kecuali disebut lain di sini. Penanda **[keputusan pembuat desain]** berarti bagian itu usulan saya, bukan keputusan pemilik.

## 1. Maksud dan alasannya

Video iklan donasi sekarang dibuat di sesi Claude Code yang dipandu pemilik langsung. Contohnya Tebar Qur'an v3 dan versi 30 detiknya. Langkah-langkahnya sudah dibakukan dalam skill `video-iklan-donasi`. Tetapi agen Difund (tugas terjadwal "Pekerja Difund") belum bisa memakainya karena:

- Difund tidak punya jenis tugas untuk video. `storyboard video` hanya menghasilkan teks.
- Difund hanya menerima, menyimpan dan menampilkan gambar (PNG/JPEG/WebP, maksimal 8–10 MB).
- Lingkungan agen hanya bisa membuka `indit.amalsholeh.com` dan `amalsholeh.com`, ditambah registri paket (npm, PyPI) dan konektor MCP. Bahan yang dipakai skill (Google Fonts, Mixkit, model Whisper dari Hugging Face) tidak bisa diunduh agen.
- Tugas terjadwal "Pekerja Difund" belum memiliki konektor Speko, padahal narasi dibuat dengan Speko.

Pemilik ingin **agen Difund bisa membuat video iklan donasi dari tugas di Difund, lalu pemilik meninjaunya di Difund**. Polanya sama dengan konten gambar: agen bekerja, pemilik menyetujui atau meminta revisi.

Keputusan pemilik dalam percakapan:
- **Dua kali tinjau.** Storyboard (naskah narasi, adegan, foto) disetujui dulu. Baru setelah itu agen membuat video, lalu video ditinjau. Alasannya: membuat video mahal (narasi Speko, render beberapa menit), jadi kesalahan naskah harus tertangkap sebelum render.
- **Penyimpanan: Google Drive**, sama seperti gambar, diputar di Difund lewat rute yang bisa melompat ke detik mana pun (pendekatan A di bagian 8).
- **Storyboard menunggu copy disetujui**, sama dengan konten gambar, supaya naskah video selalu sesuai copy final. Akibatnya video selesai kira-kira setengah hari lebih lambat (agen bekerja 3 kali sehari).
- Tahap 2 (mengirim video ke Meta sebagai iklan) dirancang terpisah.

## 2. Tujuan, bukan tujuan, dan yang harus dihindari

### Tujuan
1. Jenis tugas baru `konten video` (peran `video editor`), dikerjakan agen dari storyboard yang sudah disetujui.
2. Storyboard video punya isi wajib yang cukup untuk dibuat videonya tanpa bertanya lagi.
3. Agen mengunggah video MP4 (dan satu gambar sampul) ke Difund. Difund menyimpannya di Drive per versi.
4. Pemilik memutar video di halaman tugas dan bisa menggeser ke detik mana pun, lalu memakai tombol yang sudah ada: Setujui, Minta revisi, Batalkan.
5. Semua bahan pembuat video (template Remotion, skrip, huruf, backsound berlisensi, SOP) disajikan Difund sebagai "kit video", seperti kit desain gambar.
6. Satu sumber SOP: skill di repo dan agen memakai template dan skrip yang sama.

### Bukan tujuan (sekarang)
- Mengirim video ke Meta. `materiIklan` tetap hanya "gambar" dan `validasi.ts` tetap menolak "Konten video belum didukung" (Tahap 2).
- Klip video lapangan sebagai bahan. Agen hanya memakai foto: `foto` dari Link konten (Difund hanya membaca gambar dari sana), `fotoWeb`, dan foto stok. Klip video ditambah kemudian bila perlu.
- Merender video di server Difund. Server Difund (node:22-alpine) tidak memiliki Chromium dan ffmpeg dan tidak akan diberi.
- Menyunting video di peramban, atau memotong dan mengubah ukuran video di server.
- Menampilkan `hasil` sebagai Markdown. Hasil tetap tampil sebagai paragraf biasa, jadi storyboard ditulis dalam format yang tetap enak dibaca sebagai teks biasa.
- Ukuran selain 1080x1920. Satu berkas 9:16 dengan zona aman y 270–1500 sudah dipakai untuk Feed 4:5, Reels dan Story.

### Yang harus dihindari (gagal walau jalan)
- Video yang menampilkan foto stok atau gambar buatan AI seolah dokumentasi penerima manfaat. Aturan foto konten gambar berlaku penuh.
- Backsound tanpa lisensi yang jelas, atau diambil dari luar kit.
- Video yang dibuat sebelum storyboard disetujui, atau yang naskahnya menyimpang dari storyboard tanpa dicatat.
- Unggahan yang membuat server Difund kehabisan memori, atau tautan video yang bisa dibuka tanpa tanda tangan.
- Tanpa logo Amal Sholeh, atau dengan kartu logo di bawah tombol CTA. Pelajaran dari revisi v3: logo putih kecil di kiri atas sepanjang video.

## 3. Batasan

- **Jaringan agen:** hanya `indit.amalsholeh.com`, `amalsholeh.com`, registri paket, dan konektor MCP. Lingkungan "Difund agen" tidak bisa diubah dari sesi pembangun. Bila perlu host baru, pemilik yang mengubahnya.
- **Alat di wadah agen:** Chromium di `/opt/pw-browsers/chromium` (kit desain sudah memakainya), `ffmpeg`/`ffprobe`, Python 3, Node. Remotion dirender dengan `--browser-executable=/opt/pw-browsers/chromium --concurrency=1`.
- **Speko:** narasi Gemini Aoede (`gemini-3.8-flash-lite-tts`, google-tts, id-ID), dibuat sekali jalan. Waktu per kata diambil dengan `audio_transcribe` (`synthesis_id`, `word_timestamps: true`), bukan Whisper. Berkas audio tidak diunduh dari host Speko: harness Claude Code menyimpan audio hasil `audio_synthesize` sebagai berkas `tool-results/mcp-Speko-blob-*.wav` (sudah terbukti di sesi pembuatan Tebar), dan `vo_ambil.py` mengambil base64 dari berkas hasil bila blob tidak ada. Jadi tidak perlu host baru. Uji ujung ke ujung (bagian 9) memastikan hal yang sama terjadi di sesi agen. **Pemilik harus menambahkan konektor Speko ke tugas terjadwal "Pekerja Difund"** (sekarang hanya Meetings dan Canva).
- **Lisensi Remotion:** gratis untuk organisasi nirlaba. Pemilik memastikan status badan hukum Amal Sholeh.
- **Penyimpanan:** baris konten di Google Sheets (tab Konten), berkas di Drive `Difund/Konten/<programId>/<tugasId>/`.
- **Rute publik `/api/berkas/...`** tidak memakai sesi. Tanda tangan HMAC pada tautan adalah satu-satunya otorisasi, berlaku 1–2 jam.
- **Batas unggahan:** Next tidak membatasi body route handler. Batas proxy Coolify tidak terdokumentasi dan harus diuji (bagian 9).
- **Data pribadi:** tidak ada email atau nomor telepon di teks maupun narasi.

## 4. Alur

```
strategi (tugas umum)
 ├─ brief            → disetujui
 ├─ copy             → disetujui
 ├─ storyboard video (video editor) → antre sampai copy disetujui → menunggu persetujuan → disetujui   ← tinjauan 1
 └─ konten video     (video editor) → antre … dikerjakan → unggah video → menunggu persetujuan → disetujui   ← tinjauan 2
```

1. **Strategi membuat sub-tugas.** Bila keputusan memerlukan video, strategi membuat sub-tugas `storyboard video` (peran `video editor`) setelah `brief` dan `copy`, lalu `konten video` (peran `video editor`). Untuk beberapa varian video dibuat satu pasang storyboard dan konten video per varian. Judul dan `isi` tugas menyebut variannya, seperti varian copy di konten gambar.
2. **Storyboard** baru dikerjakan setelah semua `copy` saudara yang tidak dibatalkan `disetujui` (keputusan pemilik). Sebelum itu Difund menolak pindah ke `dikerjakan` atau `menunggu persetujuan` dengan 409 "Copy belum disetujui pemilik", dan agen membiarkannya `antre` lalu menyebutnya di akhir sesi sebagai "menunggu copy disetujui". Jadi storyboard biasanya dikerjakan di sesi berikutnya, bukan di sesi yang sama dengan brief dan copy. Isinya mengikuti bagian 5. Pemilik menyetujui atau meminta revisi.
3. **Konten video** baru bisa `dikerjakan`, menerima unggahan, dan diajukan bila:
   - minimal satu `storyboard video` saudara (induk dan keputusan sama) sudah `disetujui`; saat unggah, `data.storyboardId` wajib menunjuk storyboard saudara yang `disetujui` dan menjadi dasar video itu. Jadi tiap varian hanya menunggu storyboard-nya sendiri; agen memilih storyboard menurut varian yang disebut di judul atau `isi` tugas **[keputusan pembuat desain]**; dan
   - semua `copy` saudara yang tidak dibatalkan sudah `disetujui` (aturan yang sama dengan konten gambar).

   Selain itu Difund menolak dengan 409 "Storyboard belum disetujui pemilik". Agen membiarkan tugas `antre` dan menyebutnya di akhir sesi sebagai "menunggu storyboard disetujui".
4. **Agen membuat video** dengan kit video (bagian 6), mengunggah (bagian 7), menulis ringkasan di `hasil`, lalu mengajukan. Pengajuan ditolak bila belum ada video yang diunggah setelah revisi terakhir (aturan `pastikanKontenSudahDiunggah` diperluas ke `konten video`).
5. **Pemilik meninjau** video di halaman tugas (bagian 7.3).
6. **Revisi.** Agen membaca `catatanPemilik`:
   - Bila catatan menyangkut kata-kata narasi, narasi dibuat ulang dengan Speko, lalu dipotong, ditranskripsi dan dirender lagi.
   - Bila hanya visual atau musik, narasi lama dipakai ulang. Sesi berikutnya berjalan di wadah baru dan Speko hanya menyimpan audio sekitar 24 jam, jadi narasi asli disimpan Difund: setiap unggahan menyertakan `narasi` (`vo-asli.wav`) dan `kataAsli` (`kata-asli.json`), dan agen mengambilnya lagi lewat tautan bertanda dari `GET /api/agen/tugas/<id>/konten` (bagian 7.2). **[keputusan pembuat desain]**
   - Setiap unggahan menjadi versi baru.

   Bila catatan menuntut perubahan naskah yang besar (alur cerita, hook, CTA), agen tetap mengerjakannya dan mencatat bedanya dengan storyboard di `hasil`. Storyboard tidak dibuka ulang. **[keputusan pembuat desain]**

## 5. Storyboard video: isi wajib

Panduan agen menambahkan aturan untuk `storyboard video`. `hasil` berisi bagian-bagian berikut dalam teks biasa: judul bagian di baris sendiri, butir bernomor, tanpa tabel.

1. **Varian copy yang dipakai** dan durasi target (bawaan 30 detik; versi sekitar 50 detik hanya bila brief memintanya).
2. **Naskah narasi lengkap** per potongan (A, B, C, …), kata per kata, memakai "Anda", dengan tanda tekanan sesuai `naskah.md` di SOP.
3. **Adegan berurutan:** untuk tiap adegan nomor, perkiraan detik, potongan narasi yang mengiringi, foto yang dipakai (nama berkas dari `foto`/`fotoWeb`/stok), gerak kamera, dan teks layar.
4. **Hook** (3 detik pertama) dan **CTA penutup** (teks tombol).
5. **Suasana musik:** trek dari kit (id trek), bagian sedih dan bagian harapan.
6. **Catatan izin:** foto orang yang wajahnya jelas, tokoh publik, dan pengingat label "suara AI".

Teks layar dan narasi berasal dari copy yang disetujui. Video editor boleh memendekkan dan memecah kalimat tetapi tidak mengubah fakta, sama seperti aturan desainer. Fakta program hanya dari `halaman` di detail program.

## 6. Kit video

### 6.1 Isi dan letak

Kit disajikan tanpa login di `public/aset/video/`, didaftar di `berkas.txt`, dan diunduh agen dengan loop curl yang sama dengan kit desain:

```
public/aset/video/
  berkas.txt
  SOP.md                 ← ringkasan alur untuk agen + rujukan ke sop/*
  sop/naskah.md, sop/suara.md, sop/visual.md, sop/cek-kualitas.md
  proyek/package.json    ← remotion, @remotion/cli, @remotion/media dipatok 4.0.549; tanpa @remotion/google-fonts
  proyek/tsconfig.json, proyek/remotion.config.ts
  proyek/src/Root.tsx, proyek/src/Iklan.tsx   ← template dengan objek KONTEN
  proyek/public/font/*   ← Plus Jakarta Sans, Lora italic, Noto Naskh Arabic + OFL.txt
  skrip/*.py, skrip/*.sh  ← crop_vertikal, buat_efek, vo_jeda, vo_potong, vo_kata_speko, peta_musik, lembar_cek, lembar_foto, selesaikan
```

Logo Amal Sholeh diambil dari `logo.amalsholeh` di detail program, seperti konten gambar.

**Musik tidak publik.** Lisensi Mixkit melarang membagikan trek sebagai berkas lepas, jadi trek disimpan di luar `public/` (`aset-agen/musik/<id>.mp3` dan `aset-agen/musik/LISENSI.md`, ikut ke image Docker) dan disajikan lewat `GET /api/agen/aset/musik/<id>` yang memakai token agen seperti rute agen lain. Daftar trek (`GET /api/agen/aset/musik`) mengembalikan id, judul, suasana, lisensi, dan titik bagian sedih/harapan. **[keputusan pembuat desain]**

### 6.2 Satu sumber dengan skill **[keputusan pembuat desain]**

`.claude/` tidak ikut ke image Docker (`.dockerignore`), jadi kit harus berada di `public/aset/video/`. Supaya tidak ada dua salinan:
- template, skrip, huruf dan `sop/*.md` **dipindah** ke `public/aset/video/`; musik ke `aset-agen/musik/`;
- skill `video-iklan-donasi` hanya menyimpan `SKILL.md` yang merujuk ke `public/aset/video/` (jalur di repo);
- perbedaan sesi Claude Code dan agen (asal foto, cara mengunggah, Whisper lokal atau Speko) ditulis sebagai dua jalur singkat di `SOP.md`.

`stt.py` (faster-whisper) tetap boleh dipakai di sesi Claude Code, tetapi jalur agen memakai `vo_kata_speko.py`.

### 6.3 Huruf tanpa Google Fonts

Template memuat huruf dari `public/font/` lewat `@font-face` atau `FontFace` dengan `staticFile`, dan menunggu huruf siap sebelum render (`delayRender`/`continueRender`). Hasil render harus tetap sama dengan versi Google Fonts.

### 6.4 Waktu kata dari Speko

Narasi dibuat sekali (`vo-asli.wav`, `synthesis_id`), lalu:
1. `audio_transcribe` dengan `synthesis_id` dan `word_timestamps: true` menghasilkan `kata-asli.json` (`words[{text,start_ms,end_ms}]`).
2. `vo_jeda.py` dan `vo_potong.py` menulis **peta waktu** (`peta.json`): untuk tiap potongan, rentang sumber di `vo-asli.wav`, rentang hasil, dan tempo `atempo`.
3. `vo_kata_speko.py` memetakan waktu tiap kata dari `kata-asli.json` lewat `peta.json` ke waktu di potongan masing-masing. Hasilnya `kata.json` dengan bentuk yang sama dengan yang dipakai template sekarang.

Kata dari transkripsi dicocokkan ke naskah storyboard, sehingga ejaan di layar mengikuti naskah, bukan hasil dengar. Kata yang gagal dicocokkan dicetak sebagai `MASALAH`.

### 6.5 Musik

Kit berisi 2–4 trek dengan suasana berbeda, semuanya dengan lisensi yang mengizinkan iklan tanpa atribusi. Trek pertama: Mixkit 614 "Silent Descent" (Mixkit Stock Music Free License). `LISENSI.md` mencatat untuk tiap trek: id, judul, sumber, lisensi, tanggal diperiksa, titik `musikSedihMulai`/`musikHarapanMulai`. Agen hanya memakai trek dari kit.

## 7. Difund

### 7.1 Jenis tugas dan alur

- `JENIS_TUGAS` ditambah `konten video`. Skema, label UI, dan panduan menyesuaikan.
- `MAKS_SUB_TUGAS` naik dari 10 ke 16: brief, copy, beberapa konten gambar, kampanye baru, ditambah sepasang storyboard dan konten video per varian video melewati 10. **[keputusan pembuat desain]**
- `alur.ts`:
  - fungsi baru `pastikanStoryboardDisetujui` (aturan di bagian 4.3), dipanggil untuk `konten video` saat pindah ke `dikerjakan`/`menunggu persetujuan` dan saat unggah;
  - `pastikanCopyDisetujui` berlaku juga untuk `storyboard video` dan `konten video`. Pesan galatnya tidak lagi menyebut "konten gambar" saja;
  - `pastikanKontenSudahDiunggah` berlaku juga untuk `konten video`.
- Persetujuan, revisi dan pembatalan oleh pemilik tidak berubah.

### 7.2 Unggah: `POST /api/agen/tugas/<id>/video`

Body `multipart/form-data`:
- `video`: MP4 (H.264 + AAC), 1080x1920, durasi 10–75 detik, maksimal **50 MB** (target 15–25 MB).
- `sampul`: JPEG 1080x1920 dari bingkai hook, maksimal 2 MB. Dipakai sebagai poster pemutar dan nanti sebagai thumbnail iklan video di Tahap 2.
- `data`: JSON dengan isi berikut.
  - `teks{utama,judul,deskripsi,cta}`: sama dengan konten gambar, dari copy.
  - `fotoDipakai[]`: sama dengan konten gambar.
  - `musik`: id trek kit.
  - `suara`: misalnya `"Speko Gemini Aoede"`.
  - `durasi`: detik, dari `ffprobe`.
  - `storyboardId`: id tugas `storyboard video` saudara yang `disetujui` (bagian 4.3).
- `narasi`: WAV narasi asli sebelum dipotong, maksimal 10 MB.
- `kataAsli`: JSON hasil transkripsi Speko untuk narasi itu, maksimal 200 KB.

Aturan:
- **Ukuran dicek sebelum body dibaca:** `Content-Length` lebih dari 54 MB langsung 413. Pembacaan juga berhenti dan memberi 413 bila body melewati batas tanpa `Content-Length`.
- **Memeriksa MP4 di server tanpa ffmpeg:** kotak `ftyp` dengan merek MP4/ISO, lalu lebar×tinggi dan durasi dibaca dari kotak `moov` (`tkhd`, `mvhd`). Berkas ditolak 400 dengan pesan jelas bila bukan MP4, ukuran gambarnya bukan 1080x1920, atau durasinya di luar batas. `durasi` di `data` harus cocok dengan hasil baca server dalam selisih 0,5 detik. Sampul diperiksa dengan `jenisGambar` dan ukuran pikselnya.
- **Skema `data` divalidasi Zod;** `memuatDataPribadi` berlaku untuk teks. `musik` harus id yang ada di daftar trek kit. Daftar trek dibaca dari satu modul bersama yang juga dipakai untuk menguji `LISENSI.md`.
- **Hanya tugas `konten video`** berstatus `antre`, `dikerjakan` atau `revisi` (409 bila lain), dengan aturan storyboard dan copy di bagian 4.
- **Simpan:** semua diperiksa dulu, lalu video, sampul, narasi dan kataAsli diunggah ke `Difund/Konten/<programId>/<tugasId>/` sebagai `v{n}-1080x1920.mp4`, `v{n}-1080x1920-sampul.jpg`, `v{n}-narasi.wav` dan `v{n}-kata.json`. Unggahan video ke Drive memakai unggah *resumable*. Galat ditangani seperti `simpanKonten`: pesan "kirim ulang untuk membuat versi baru".
- **Baris Konten:** satu baris per versi video. Tab Konten mendapat kolom baru di ujung kanan:
  - `media`: `gambar` atau `video`; kosong dibaca `gambar`, jadi baris lama tetap sah;
  - `sampulFileId`, `narasiFileId`, `kataFileId`;
  - `storyboardId`;
  - `durasi`;
  - `musik`;
  - `suara`.
- **Berhasil:** 201 dengan `{ versi, konten }`.
- **`GET /api/agen/tugas/<id>/konten`** yang sudah ada ikut mengembalikan baris video beserta tautan bertanda ke video, narasi dan kataAsli, supaya agen bisa memeriksa setelah 5xx dan memakai ulang narasi saat revisi.

### 7.3 Pemutaran: `GET /api/berkas/video/<fileId>?exp&sig`

- Tanda tangan memakai kunci berkas yang sama dengan awalan `video:`, sehingga tautan gambar tidak bisa dipakai untuk video dan sebaliknya. Fungsi pembuatnya: `buatTautanVideo(fileId)`.
- Gateway Drive mendapat `metaBerkas(fileId)` (nama, mimeType, size) dan `aliranBerkas(fileId, range?)`. `aliranBerkas` memanggil `files.get alt=media` dengan header `Range` dan mengembalikan aliran, **tanpa memuat seluruh berkas ke memori**.
- Rute ini:
  - hanya melayani `video/mp4` hingga 60 MB, ditambah `audio/wav` (narasi) dan `application/json` (kataAsli) hingga 10 MB yang namanya dibuat Difund;
  - mendukung `Range: bytes=a-b` dan `bytes=a-` (206 dengan `Content-Range`), juga tanpa Range (200);
  - selalu mengirim `Accept-Ranges: bytes`, `Content-Type: video/mp4`, `X-Content-Type-Options: nosniff`, dan `Cache-Control: private, max-age=300`;
  - mengembalikan 416 untuk rentang di luar ukuran, 404 untuk berkas yang bukan MP4 atau tidak ada, dan 503 bila Google tidak tersambung, tanpa membocorkan petunjuk login.
- Rute gambar `/api/berkas/<fileId>` tidak diubah.

### 7.4 Halaman tugas

`PaketKonten` (atau komponen saudara `PaketVideo`) menampilkan, per versi (terbaru dulu, seperti sekarang):

```
┌──────────── Versi 2 · 14 Des 2026 10.12 ────────────┐
│  ┌─────────┐   Teks utama  …                        │
│  │ ▶ video │   Judul       …                        │
│  │  9:16   │   Deskripsi   …                        │
│  │ (poster)│   CTA         Donasi Sekarang          │
│  └─────────┘   Durasi      30 detik                 │
│  Buka di Drive Musik       Silent Descent (Mixkit)  │
│                Suara       Speko Gemini Aoede (AI)  │
│                Foto asli dipakai  • …               │
└─────────────────────────────────────────────────────┘
```

- Pemutar: `<video controls playsInline preload="metadata" poster={tautan sampul}>`, tinggi maksimal sekitar 480 px seperti gambar 9:16 sekarang.
- Di dekat tombol Setujui, sebelum pemilik menyetujui, tampil pengingat satu baris: "Video memakai suara AI. Dengarkan sampai habis, dan pastikan izin foto orang yang wajahnya jelas."
- `susunPaket` membedakan `media`. Versi video tidak tercampur dengan versi gambar (satu tugas hanya punya satu jenis).

### 7.5 Panduan agen

- **Peran dan jenis tugas:** `konten video` ditambahkan ke daftar jenis. Aturan pembuatan sub-tugas di bagian 4.1 ditambahkan: urutan brief → copy → storyboard video → konten video. Iklan baru dan kampanye baru tetap hanya dari konten gambar sampai Tahap 2.
- **`storyboard video`:** isi wajib di bagian 5. Storyboard dikeluarkan dari aturan "sub-tugas yang dibuat di sesi ini dikerjakan langsung di sesi yang sama" (langkah 3 bagian Pekerja); ia menunggu copy disetujui seperti konten gambar.
- **Bagian baru "Mengerjakan konten video"**, setara "Mengerjakan konten gambar":
  1. Cek alat: `ffmpeg -version` dan Chromium. Bila tidak ada, berhenti dan laporkan.
  2. Unduh kit.
  3. `npm ci` di `proyek/`.
  4. Pilih dan unduh foto, lalu lihat dulu (aturan foto sama).
  5. Buat narasi dengan Speko.
  6. Potong narasi, ambil waktu kata, isi `KONTEN` dan daftar adegan.
  7. Render.
  8. `selesaikan.sh`: master loudness -14 LUFS, true peak -1,5 dBFS, H.264 crf yang menghasilkan 15–25 MB.
  9. Cek dengan lembar cek dan baca `cek-kualitas.md`.
  10. Unggah dengan `curl -F`.
  11. Tulis `hasil` dan ajukan.

  Galat yang khas ditulis sama rinci dengan konten gambar: 409 storyboard, 413, 400 ukuran atau durasi, Speko tidak tersedia, Drive belum tersambung.
- **Bila konektor Speko tidak ada di sesi:** berhenti, biarkan tugas `antre`, sebut di akhir sesi "konektor Speko belum dipasang di tugas terjadwal".

## 8. Pendekatan yang dipertimbangkan

| | Penyimpanan dan pemutaran | Untung | Rugi |
|---|---|---|---|
| **A (dipilih pemilik)** | Drive, diputar lewat rute Difund yang mendukung Range | Sama dengan gambar; arsip di Drive bisa dibuka tim; Tahap 2 bisa mengambil dari Drive | Setiap pemutaran lewat server Difund dari Drive, sedikit lebih lambat |
| B | Volume `/data` di server Coolify | Pemutaran paling cepat, kode paling sederhana | Volume hanya untuk token dan tidak dicadangkan; video bisa hilang saat pindah server; disk penuh; tim tidak bisa melihat di Drive |
| C (dibuang) | Agen mengunggah langsung ke Drive | Server tidak dilewati | Agen tidak punya kredensial Google dan tidak bisa membuka Google |

Cara mengirim berkas:
- **Multipart (dipilih):** satu permintaan berisi video, sampul dan data.
- **JSON base64 seperti gambar:** menambah sepertiga ukuran dan memuat semuanya ke memori dua kali.
- **Dua langkah (unggah lalu data):** menambah keadaan setengah jadi. **[keputusan pembuat desain]**

Waktu kata:
- **Speko transkripsi (dipilih):** agen sudah memakai Speko, dan model Whisper tidak bisa diunduh dari lingkungan agen.
- **Whisper:** tidak bisa dipakai karena alasan yang sama.

## 9. Diserahkan ke pembuat

- **Cara membaca kotak MP4:** pengurai kecil sendiri atau paket npm kecil tanpa biner. Pilih yang lebih sedikit kode dan teruji dengan berkas MP4 nyata dari `scripts/selesaikan.sh`.
- **Unggah resumable ke Drive:** lewat googleapis atau permintaan manual. Pastikan berkas 50 MB berhasil dan memori server tidak melonjak berlipat.
- **Uji batas proxy Coolify:** unggah 30–50 MB ke rute baru di produksi setelah dipasang. Bila proxy menolak, catat batasnya dan turunkan target ukuran atau minta pemilik mengubah pengaturan proxy.
- **Bentuk `peta.json`** dan perubahan pada `vo_jeda.py`/`vo_potong.py`. Ujinya: buat narasi baru dengan Speko, petakan waktu kata Speko lewat `peta.json`, lalu bandingkan dengan `stt.py` (Whisper) pada potongan yang sama. Selisih median paling banyak 80 ms dan selisih terbesar paling banyak 200 ms. `kata30.json` lama tidak dipakai karena tidak ada di repo dan `synthesis_id`-nya sudah kedaluwarsa.
- **Pemindahan skill ke kit** dan pembaruan `SKILL.md`. Uji `tests/aset-video.test.ts`, setara `tests/aset-desain.test.ts`: semua berkas di `berkas.txt` ada, semua huruf yang dirujuk template ada, setiap trek musik punya entri lisensi.
- **Tata letak UI** selain sketsa di 7.4, dan label jenis tugas di daftar tugas.
- **Uji ujung ke ujung sekali** di sesi pembangun, dengan langkah persis seperti panduan, memakai kit dari Difund lokal: unduh kit, `npm ci`, render 30 detik, unggah ke Difund lokal, putar dan geser di halaman tugas.
