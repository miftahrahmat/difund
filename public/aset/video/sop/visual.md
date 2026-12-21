# Visual, tata letak, dan kode Remotion

Semua yang di bawah ini sudah ada di template `proyek/src/Iklan.tsx`. Bagian ini menjelaskan
nilainya supaya bisa diubah dengan sadar, bukan ditebak.

## Mengadaptasi template untuk kampanye baru

Template `Iklan.tsx` adalah video Tebar Qur'an yang sudah jadi. Untuk program lain,
ganti hal-hal berikut, berurutan:

1. **`KONTEN`** (paling atas): jumlah kata hook besar, titik zoom hook, indeks kata ganti foto
   di adegan Ayat, teks tombol ajakan, dalil (Arab, arti, sumber), kalimat ajakan penutup,
   tombol penutup, titik mulai bagian sedih dan bagian harapan di `bgm.mp3`.
   Dalil diambil dari dokumen program atau ayat/hadits yang sumbernya jelas; kalau tidak ada,
   kosongkan `dalilArab`/`dalilArti`/`dalilSumber` dan hapus dua `div` dalil di `Penutup`.
2. **`ADEGAN`**: satu baris per adegan `{ id, d, vo, voAt }`. `vo` = kunci potongan di
   `kata.json`/`A.wav…`. Durasi = durasi potongan (`durasi.json`) + 0,2–0,5 dtk.
3. **`VO_DUR`**: salin dari `public/v2/durasi.json`.
4. **`TEKAN`**: kata kunci yang tetap emas, ditulis **persis** seperti di `kata.json`, termasuk
   tanda baca yang menempel (`"rapuh,"`, `"mengaji."`).
5. **Adegan dan komponennya** di `Iklan` (komponen utama, bagian bawah file):
   - Adegan biasa pakai `FotoVO` (`src` = nama foto di `public/v2`, `grade`, Ken Burns).
   - Komponen khusus: `Hook` (adegan pertama), `Ayat` (dua foto, ganti di satu kata),
     `Cliff` (gelap + kalimat menggantung), `Bahagia` (jeda rasa, foto digeser), `Penutup`.
     Boleh dipakai ulang, diganti namanya, atau dibuang.
   - Id adegan yang dipakai logika audio/tombol: `cliff` (musik sedih memudar), `tiba` (kilatan
     putih, efek transisi, musik harapan mulai), `bahagia` (musik naik), `bacaBaru` (tombol
     ajakan muncul 1,2 dtk setelahnya, yaitu saat kalimat "Satu mushaf dari Anda"), `penutup`.
     Kalau id ini diganti, ganti juga di `MULAI.<id>` / `DURASI("<id>")` dalam komponen utama
     dan fungsi audio.
6. **Komposisi** di `Root.tsx` terdaftar sebagai `Iklan`; durasi otomatis dari `TOTAL`.
7. Periksa: `npx tsc --noEmit`, lalu cari sisa teks lama
   (`grep -n "Qur'an\|mushaf\|santri" src/*.tsx`).

## Kanvas dan area aman

- 1080×1920, 30 fps, satu file untuk Feed, Reels dan Story.
- Teks dan elemen penting hanya di **y 270–1500, x 70–1010**:
  Feed memotong ke 4:5 (y 285–1635), Story/Reels menutupi atas (profil, progress) dan bawah
  (caption, tombol, nama akun).
- Posisi yang dipakai: logo kecil top 292 kiri 70; teks besar hook top 400; teks besar
  cliffhanger top 820; teks besar jawaban top 1120; caption top 1110 (`CAP_TOP`);
  tombol ajakan top 1400; penutup: blok teks top 440, tombol top 1230.

## Rangka waktu di kode

`ADEGAN` = daftar `{ id, d (detik), vo (ID potongan atau null), voAt (jeda sebelum narasi) }`.
`MULAI` dan `TOTAL` dihitung otomatis. Durasi adegan = durasi potongan narasi + ±0,2–0,5 dtk
napas; adegan tanpa narasi (jeda rasa, penutup) 2,5–3 dtk. Ganti satu angka, semua bergeser.

## Gambar

- Komponen `Foto`: gambar penuh dengan grading + Ken Burns (`dari` → `ke` skala, `asal` titik
  zoom) + cara masuk (`gelap` = muncul dari hitam, `putih` = kilatan putih untuk momen jawaban,
  `potong` = langsung).
- Grading: `sedih` (saturasi 0,5, redup, lapisan biru multiply) untuk masalah dan kalimat penutup;
  `hangat` (saturasi 1,15, lapisan oranye soft-light) untuk jawaban, kebahagiaan dan ajakan;
  `netral` untuk yang masih menunggu. Perubahan dari dingin ke hangat itulah yang "terasa".
- Ganti gambar setiap 2–5 dtk. Satu adegan boleh berganti foto di kata tertentu
  (contoh `Ayat`: ganti foto pada kata "tapi").
- Hook: zoom dari close-up (skala ±2,35 di titik benda) lalu mundur ke 1,0 dalam ±3,5 dtk.
  Butuh potongan foto lebar (`crop_vertikal.py --lebar`) agar tetap tajam.
- Jeda rasa: geser `objectPosition` 22% → 78% pada foto lebar (`--lebar 1.8`).
- `Finishing` di atas setiap foto: gradasi atas/bawah (keterbacaan teks), vinyet radial, grain
  film (`grain.png`, opacity 0,07, posisi acak per frame).

## Teks layar (`Teks`)

- Kata muncul saat diucapkan (dari `kata.json`), kata yang sedang diucapkan emas `#F5C451` dan
  sedikit membesar, kata di set `TEKAN` tetap emas.
- Gaya `caption`: Plus Jakarta Sans 800, 64 px. Gaya `besar`: Lora italic 600, 92 px.
- Hook memakai `tampilSemua` (kalimat pertama sudah tampil di frame 0) dan `hilangPada`
  (memudar saat caption berikutnya mulai).
- Huruf Arab: Noto Naskh Arabic 700 (Amiri tampak rusak di render ini).
- Huruf dimuat dari `public/font/` dengan `loadFont` dari `@remotion/fonts` (berkas woff2 ikut di
  kit, lisensi di `OFL.txt`); jangan memuat huruf dari Google Fonts atau URL lain. Huruf baru:
  salin woff2 dari paket npm `@fontsource/<nama>` ke `public/font/` beserta lisensinya.

## Logo Amal Sholeh

- File: `.claude/skills/video-iklan-donasi/assets/logo-amalsholeh.png` di repo Difund (agen:
  logo dari detail program, lihat `SOP.md`), disalin ke `public/v2/logo.png` (829×211, oranye +
  abu-abu, latar transparan). Teks abu-abunya tidak terbaca di atas foto gelap, jadi di video dipakai **versi putih**:
  `filter: brightness(0) invert(1) drop-shadow(0 2px 10px rgba(0,0,0,.55))`, lebar 236 px,
  kiri 70, top 292, opacity 0,92, tampil dari frame 0 sampai akhir (komponen `LogoKecil`,
  Sequence-nya diletakkan **setelah** Penutup agar berada di lapisan paling atas).
- Jangan menambah kartu logo di bawah tombol ajakan (ditolak pengguna). Jangan memakai logo
  lembaga lain, dan hindari klip yang sudah berlogo lembaga lain.

## Tombol ajakan

- `AjakanBawah`: pil emas `KONTEN.tombolAjakan` + "→" (kata kerja sesuai program:
  Wakafkan / Sedekahkan / Bantu …), top 1400, berdenyut halus. Muncul 1,2 dtk setelah adegan
  yang berisi ajakan pribadi ("… dari Anda"), bukan di awal bagian ajakan, lalu bertahan sampai
  penutup.
- Penutup: tombol "Donasi Sekarang" (sama dengan tombol CTA di Meta).

## Penutup

Foto subjek pembuka diburamkan + lapisan hijau gelap, dalil Arab (emas) + terjemahan + sumber,
satu kalimat ajakan serif besar, tombol "Donasi Sekarang". Cek dalil dan terjemahannya dengan
sumber dari dokumen program; jangan mengarang hadits atau ayat.

## Adegan klip

Rekaman asli lapangan (klip di Link konten program, `klip` pada detail program) lebih kuat
daripada foto stok untuk suasana dan kegiatan: orang bergerak, tempat terasa hidup. Pakai
sebagai pelengkap foto, bukan pengganti seluruh adegan.

- Klip dipotong **setelah** durasi `d` tiap adegan di `ADEGAN` final, dengan `durasi-detik` ≥ `d` adegan itu.
  `<OffthreadVideo>` menahan frame terakhir bila klip lebih pendek dari adegannya (gambar membeku di ujung).
  Rentang bagus di klip biasanya beberapa detik; bila lebih pendek dari adegan, pecah adegan jadi klip lalu foto
  (dua `Sequence`, seperti pola `Ayat`). Klip panjang tidak diputar utuh.
- Alur: unduh klip dari tautan `klip[].url` → `python3 ../skrip/lembar_klip.py raw/*.mp4 raw/*.mov --keluar look/klip`
  lalu **lihat** lembarnya → pilih detik awal yang bagus → setelah `ADEGAN` final, `bash ../skrip/potong_klip.sh raw/tawaf.mp4 <mulai> <durasi> public/v2/klip_tawaf.mp4 [fokus-x-persen]`
  (hasil 1080x1920, 30 fps, tanpa suara; baris sukses menyebut durasi video hasilnya, cocokkan dengan `d`; klip mendatar dipotong di sekitar `fokus-x-persen`) →
  `<KlipVO id="..." src="klip_tawaf.mp4" grade="hangat" />` menggantikan `<FotoVO>` di adegan itu.
- `lembar_klip.py` yang melapor `SAMA: a = b` berarti dua berkas identik: pakai satu saja, sekali.
- Jangan pakai klip berlogo atau berspanduk lembaga lain, klip yang goyang atau buram, atau
  klip yang rentangnya `MASALAH` di `potong_klip.sh`.
- Suara asli klip mati. Bila ucapannya perlu terdengar, ikuti `sop/suara.md` (WAV dari `potong_klip.sh`).

## Jebakan kode yang pernah terjadi

- `<OffthreadVideo>` (komponen klip di template, selalu `muted`) atau `<Video>` yang suaranya juga diputar lewat `<Audio>` wajib `muted` (suara ganda).
- Spasi antar kata hilang di flex container: bungkus kata dengan `span` `inline-block` + `marginRight`.
- `kata.json` diimpor sebagai `unknown as Record<string, [string, number, number][]>`.
- Jangan pakai `useVideoConfig` bila tidak dipakai (tsc `noUnusedLocals` gagal).
- Setelah mengubah file lewat `sed`/skrip, baca ulang sebelum memakai Edit.
