---
name: video-iklan-donasi
description: SOP Amal Sholeh untuk membuat video iklan donasi vertikal (9:16, satu file untuk Feed, Reels dan Story Meta) dari foto/video lapangan, dengan narasi AI Speko (Gemini Aoede), backsound berlisensi, teks layar kata demi kata, dan logo Amal Sholeh, dirender dengan Remotion. Pakai skill ini setiap kali diminta membuat, merevisi, memperpendek atau membuat variasi video/konten video untuk program donasi, wakaf, sedekah, zakat atau kampanye galang dana (misalnya "buat video iklan", "bikin konten reels program X", "video donasi dari aset Drive ini", "versi 30 detik", "ganti hook-nya"), meskipun kata "SOP" atau "Remotion" tidak disebut.
---

# SOP video iklan donasi Amal Sholeh

Tujuan video bukan sekadar menjelaskan program. Penonton harus *merasakan* sesuatu,
lalu tergerak berdonasi. Setiap keputusan (foto, kata, musik, potongan) diuji dengan satu
pertanyaan: apakah ini menambah rasa, atau hanya menambah informasi?

SOP ini lahir dari video Tebar Qur'an (v1 → v3). Kit-nya (template Remotion, skrip, huruf,
SOP rinci) ada di repo Difund di `public/aset/video/` dan juga dipakai agen Difund, jadi
**hanya ada satu salinan**: ubah kit di sana, bukan di folder skill ini. Contoh lengkapnya:
`proyek/src/Iklan.tsx` (kode Remotion final), `proyek/src/kata.json` dan
`sop/contoh-copy-iklan.md`. Baca contoh itu sebelum membangun video baru; video baru biasanya
cukup mengganti adegan, foto, naskah dan suara. Ringkasan dua jalur (sesi Claude Code dan agen
Difund) ada di `SOP.md` kit.

## Pelajaran dari revisi pengguna

Pengguna (tim marcomm Amal Sholeh) menolak atau mengoreksi hal-hal ini. Ulangi kesalahannya
berarti satu putaran revisi terbuang:

- **v1 "belum layak posting"**: slideshow foto + teks + musik datar. Yang membuat v2 diterima:
  hook yang menghentak di frame pertama, alur cerita dengan cliffhanger, narasi yang emosional,
  grading warna yang berubah dari sedih ke hangat, teks yang muncul mengikuti suara.
- **Aset itu opsional.** Potongan video tokoh (Ustadz Abdul Somad) terasa "dipaksakan" di tengah cerita santri.
  Pakai aset hanya kalau ia melayani cerita; boleh semua foto, semua video, atau campuran.
- **Logo Amal Sholeh wajib ada**, tapi **jangan** taruh kartu logo di bawah tombol ajakan.
  Pakai logo putih kecil di kiri atas sepanjang video, termasuk kartu penutup.
- **Sapaan penonton di narasi: "Anda"** (sopan, langsung, membuat penonton merasa dialah yang
  bisa mengubah keadaan). "Sahabat" cocok untuk pembuka teks iklan, bukan di tengah narasi.

## Aturan tetap

| Aturan | Alasannya |
|---|---|
| Penerima manfaat dan kegiatan hanya dari **foto/video asli lapangan**. Stok hanya untuk suasana; jangan ambil dari Pinterest atau Google Images. | Donatur membayar untuk kenyataan; foto palsu merusak kepercayaan dan melanggar hak cipta. |
| Klaim jujur: "sebelum/sesudah" hanya bila orangnya memang sama; jangan sebut nama daerah, harga per paket, angka penerima atau "ribuan" kecuali ada datanya. | Iklan donasi diawasi ketat dan satu klaim palsu bisa menjatuhkan seluruh kampanye. |
| Logo Amal Sholeh (`$SKILL/assets/logo-amalsholeh.png`) tampil sejak frame pertama sampai akhir. | Wajib dari pengguna; juga membangun ingatan merek. |
| Narasi AI dibuat **dalam satu panggilan** Speko untuk seluruh naskah, lalu dipotong. | Setiap panggilan menghasilkan warna suara sedikit berbeda; dipanggil per kalimat, suaranya terdengar seperti orang lain-lain. |
| Render Remotion dengan `--concurrency=1`. | Render paralel pernah menghilangkan teks di beberapa frame (kedip). |
| Klip video yang suaranya diputar lewat `<Audio>` terpisah harus diberi `muted`; klip di template (`OffthreadVideo`) selalu `muted`. | Kalau tidak, suaranya terputar dua kali (+3 dB, pernah terjadi). |
| Proyek video, aset dan hasil render ada di scratchpad, bukan di repo Difund. | Berkas besar; repo hanya untuk kode dashboard. |
| Selalu sebutkan di hasil: label AI di Meta, izin foto anak/wali dan izin tokoh untuk iklan berbayar. | Hal ini tidak bisa diputuskan agen, jadi harus diserahkan ke pengguna. |
| Agen tidak bisa menilai emosi suara: minta pengguna mendengarkan narasinya. | Jujur soal batas kemampuan; jangan mengklaim suaranya "sudah emosional". |

## Alur kerja

Kerjakan berurutan. Setiap langkah punya pemeriksaan; jangan lanjut kalau pemeriksaannya gagal.

Sebutan di bawah: `$SKILL` = folder skill ini, `KIT=<repo>/public/aset/video` (kit video di
repo Difund), `$PRJ` = folder proyek video (`<scratchpad>/video/<kampanye>/`), `$PY` = Python
venv (`<scratchpad>/stt/bin/python`, cara membuatnya di `$KIT/sop/suara.md` bagian "Lingkungan
Python"). Semua skrip Python dijalankan dengan `$PY` (beberapa butuh numpy/soundfile/whisper).
Semua perintah dijalankan dari `$PRJ`.

### 1. Siapkan proyek dan kumpulkan aset

- Salin proyek Remotion kit ke `$PRJ` lalu pasang paketnya (versi dipatok di
  `package-lock.json`, Remotion 4.0.549; huruf lokal di `public/font/`, tanpa Google Fonts):
  `mkdir -p $PRJ && cp -r $KIT/proyek/. $PRJ/ && rm -rf $PRJ/node_modules && cd $PRJ && npm ci`.
  Buat folder `public/v2`, `vo`, `out`, `raw`, `look`.
- Template ada di `src/Iklan.tsx` (dengan `Root.tsx`, `index.ts`, `kata.json`). `kata.json`
  hanya pengisi agar kode bisa dikompilasi; ditimpa di langkah 3. Komposisinya terdaftar dengan
  id **`Iklan`** (dipakai di langkah 7–8).
- Aset Drive: muat alat dulu (`ToolSearch` `select:mcp__Google_Drive__search_files,mcp__Google_Drive__download_file_content`).
  Daftar isi folder dengan `search_files` (query `'<id-folder>' in parents`). File publik diunduh
  dengan `curl -L "https://drive.usercontent.google.com/download?id=<ID>&export=download&confirm=t"`;
  bila gagal (file privat), pakai `download_file_content`. Dokumen narasi program:
  `download_file_content` dengan `exportMimeType: text/plain` (`read_file_content` kadang hanya
  memberi judul).
- `$PY $KIT/skrip/lembar_foto.py raw look/foto.jpg` lalu **lihat** lembarnya. Cari:
  foto close-up yang paling menyentak (calon hook), foto masalah, foto orang yang sama setelah
  menerima bantuan (jawaban jujur), foto kebahagiaan, dan foto subjek pembuka untuk penutup (loop).
- Lihat klip video dengan `$PY $KIT/skrip/lembar_klip.py klip/* --keluar look/klip`, lalu **lihat** lembarnya dan pilih rentang yang bagus, lalu potong setelah `ADEGAN` final dengan `durasi-detik` ≥ `d` adegan (`potong_klip.sh`, `<KlipVO>`; `sop/visual.md`, bagian "Adegan klip"). Periksa ucapan klip dengan `$KIT/skrip/stt.py` sebelum memakainya. Klip yang sudah berlogo
  lembaga lain atau bersubtitle bawaan biasanya tidak cocok.

### 2. Tulis naskah dan rangka waktu

Baca `$KIT/sop/naskah.md`. Hasilnya: naskah narasi, pembagian potongan (A, B, C, …), rangka
adegan dengan durasi, teks layar, dan 5 variasi hook (untuk teks iklan dan 3 detik pertama).
Tunjukkan naskahnya ke pengguna bila kampanyenya baru; untuk revisi kecil langsung kerjakan.

### 3. Buat narasi

Baca `$KIT/sop/suara.md` bagian Narasi. Ringkasnya: satu panggilan
`mcp__Speko__audio_synthesize` (voice `Aoede`, `google-tts`, `id-ID`, instruksi busur emosi),
ambil WAV-nya, transkripsi untuk memastikan sesuai naskah, cari jeda (`vo_jeda.py`), potong per
potongan (`vo_potong.py`), lalu ambil waktu per kata (`vo_kata.py` → `src/kata.json`). Ganti
`--prompt` whisper dengan istilah program yang baru.

### 4. Pilih backsound

Baca `$KIT/sop/suara.md` bagian Backsound. Wajib: lisensi diverifikasi dengan membaca halaman
lisensinya sendiri, boleh untuk iklan berbayar di media sosial, tanpa drum/beat.

### 5. Siapkan aset visual

- Potong foto ke 9:16: `$PY $KIT/skrip/crop_vertikal.py raw/<foto>.jpg public/v2/<nama-adegan>.jpg --cx <titik tengah>`.
  Nama keluaran = nama yang dipakai di kode (template: `hook.jpg`, `rapuh.jpg`, … lihat komentar
  di baris atas template). Untuk hook (zoom dari close-up) dan jeda rasa (geser) pakai
  `--lebar 1.6–1.8`. Lalu `lembar_foto.py public/v2 look/potongan.jpg` dan lihat hasilnya.
- `$PY $KIT/skrip/buat_efek.py public/v2` membuat `grain.png` dan `transisi.wav`.
- Salin `$SKILL/assets/logo-amalsholeh.png` ke `public/v2/logo.png`.

### 6. Susun di Remotion

Baca `$KIT/sop/visual.md`, terutama bagian **"Mengadaptasi template untuk kampanye baru"**:
template masih berisi teks, indeks kata, id adegan dan titik musik Tebar Qur'an yang wajib
diganti satu per satu. Jalankan `npx tsc --noEmit` sampai bersih, lalu `grep -n "Qur'an\|mushaf\|santri" src/*.tsx`
untuk memastikan tidak ada sisa teks program lama (kecuali memang programnya sama).

### 7. Periksa frame, lalu render

- `bash $KIT/skrip/lembar_cek.sh Iklan look/cek <detik…>` di momen penting: frame pertama,
  tengah caption, cliffhanger, jawaban, munculnya tombol, penutup. Hitung detiknya dari `MULAI`.
  **Lihat** lembarnya dan perbaiki tabrakan teks, teks di luar area aman, atau logo yang mepet.
- Render penuh (±3,5 menit untuk 50 dtk; Chromium lingkungan ini ada di `/opt/pw-browsers/chromium`):
  `npx remotion render Iklan out/raw.mp4 --browser-executable=/opt/pw-browsers/chromium --codec=h264 --crf=18 --concurrency=1`

### 8. Selesaikan suara dan cek kualitas

`bash $KIT/skrip/selesaikan.sh out/raw.mp4 out/<Nama>.mp4 "<a b>" …` dengan rentang (detik,
dari `MULAI`) untuk: satu bagian narasi masalah, jeda rasa, satu bagian ajakan, penutup.
Hasilnya H.264 dengan `+faststart`, ±15–20 MB untuk 30 dtk.
Lalu jalankan daftar di `$KIT/sop/cek-kualitas.md`. Semua butir harus lulus.

### 9. Serahkan

- Kirim MP4 dan dokumen copy iklan dengan `SendUserFile` (status `normal`). Dokumen copy mengikuti
  struktur `$KIT/sop/contoh-copy-iklan.md`: alur cerita bertabel, teks utama Meta, judul,
  deskripsi, tombol, 5 variasi hook, musik dan lisensinya, daftar "Perlu dicek sebelum tayang".
- Pesan ke pengguna dalam bahasa Indonesia, singkat: apa yang berubah dan kenapa, hasil cek
  (loudness, susunan teks), apa yang perlu mereka dengarkan/putuskan, dan satu tawaran lanjutan
  (misalnya versi 30 detik). Tulis path file lengkap.
- Upload iklan dilakukan manual oleh pengguna di Meta Ads Manager: Difund (dashboard iklan
  internal Amal Sholeh) belum bisa membuat iklan video.

## Skrip (`$KIT/skrip/`)

| Skrip | Fungsi |
|---|---|
| `lembar_foto.py` | Lembar kontak berlabel nama file untuk satu folder foto |
| `crop_vertikal.py` | Potong foto ke 9:16 di titik tengah pilihan (memperingatkan foto yang berotasi EXIF) |
| `lembar_klip.py` | Lembar kontak klip video: frame tiap beberapa detik berlabel detiknya, lapor klip `SAMA` dan durasi |
| `potong_klip.sh` | Potong rentang klip jadi 1080x1920, 30 fps, tanpa suara (+ WAV suara asli bila ada) untuk `<KlipVO>` |
| `buat_efek.py` | Buat `grain.png` dan `transisi.wav` (bebas lisensi) |
| `vo_ambil.py` | Cadangan: ambil audio base64 dari file hasil Speko bila file `mcp-Speko-blob-*.wav` tidak ada |
| `stt.py` | Transkripsi + waktu per kata (cek narasi, baca ucapan klip) |
| `vo_jeda.py` | Daftar jeda di narasi penuh untuk titik potong |
| `vo_potong.py` | Potong narasi per potongan, rapatkan jeda, atempo, loudnorm, tulis `durasi.json` |
| `vo_kata.py` | Waktu per kata tiap potongan → `kata.json` untuk teks layar |
| `peta_musik.py` | Peta keras-pelan musik per 2 dtk untuk memilih bagian sedih dan bagian swell |
| `baca_halaman.js` | Baca halaman yang dirender JavaScript (mis. lisensi Mixkit) dengan Playwright (`node`, Playwright terpasang global) |
| `lembar_cek.sh` | Render frame diam di detik pilihan dan gabungkan jadi satu lembar (jalankan dari `$PRJ`) |
| `selesaikan.sh` | Normalisasi -14 LUFS / -1,5 dBFS dan laporan loudness + pergantian adegan |
