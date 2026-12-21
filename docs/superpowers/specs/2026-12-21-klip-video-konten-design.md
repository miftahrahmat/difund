# Klip video dari Link konten untuk agen video

Tanggal: 2026-12-21. Status: disetujui pemilik ("setuju, lanjut susun rencananya").

## Maksud

Agen video Difund (tugas `storyboard video` dan `konten video`) bisa membaca klip video di Link konten program,
termasuk subfolder langsungnya (misalnya "06. [Makkah]"), lalu memotongnya menjadi adegan di video iklan.
Alasannya: iklan terasa nyata dan dipercaya karena memakai rekaman asli tim lapangan, bukan foto stok. Pemicunya:
sesi "Kerjakan keputusan Difund" 21 Desember memakai foto Ka'bah dari Pixabay karena folder Makkah hanya berisi
6 video WhatsApp, dan Difund saat itu hanya mendaftar foto.

## Keadaan sekarang

- Difund mendaftar foto (JPEG, PNG, WebP) dari Link konten dan satu tingkat subfolder (`daftarFotoKonten`,
  maks 60, dibagi rata antarfolder). Video tidak didaftar.
- `GET /api/agen/program/<id>` mengirim `foto`, `fotoWeb`, tanpa video.
- Rute `GET /api/berkas/video/<id>` sudah ada (tautan bertanda `buatTautanVideo`, Range, aliran tanpa simpan),
  dengan batas `video/mp4` 60 MB.
- Template Remotion (`public/aset/video/proyek/src/Iklan.tsx`) hanya punya adegan foto. SOP suara sudah punya
  aturan suara asli klip (`<Video muted>` + `<Audio>` terpisah, musik turun ke 0,08).
- Agen tidak bisa menonton video; ia melihat gambar diam.

## Tujuan

1. Difund mendaftar video MP4 dan MOV di Link konten dan subfolder langsungnya, maks 30 klip, terbaru dulu, jatah
   dibagi rata antarfolder seperti foto. Tiap klip: nama, folder, durasi (bila Drive sudah memprosesnya), ukuran,
   tanggal ubah, dan tautan unduh bertanda.
2. Batas ukuran klip 200 MB. Klip yang lebih besar tetap disebut, tanpa tautan, dengan catatan "terlalu besar,
   kompres dulu".
3. Agen memeriksa klip sebelum memilih: unduh, buat lembar gambar per detik, cek ucapan, lalu pilih potongan
   2–4 detik. Storyboard menulis adegan klip sebagai "klip: <folder> / <nama>, detik a–b". Klip dengan ukuran
   sama dianggap duplikat. Klip yang memperlihatkan logo lembaga lain tidak dipakai.
4. Template video punya adegan klip: dipotong tegak 9:16, warna disamakan dengan adegan foto, teks narasi tetap
   tampil. Suara asli mati secara bawaan; dipakai hanya bila menguatkan, mengikuti aturan suara yang ada.
5. Klip yang dipakai tercatat di daftar aset paket video (bersama foto), supaya asalnya bisa dilacak.
6. Aturan aset asli tetap: rekaman lapangan untuk penerima manfaat dan kegiatan, stok hanya untuk suasana.

## Bukan tujuan

- Memasang video sebagai iklan Meta (masih terpisah, belum diputuskan pemilik).
- Membaca subfolder lebih dari satu tingkat, atau HEIC.
- Memakai klip di konten gambar (poster).
- Menyimpan klip di server Difund: tetap dialirkan dari Drive.

## Anti-tujuan

- Klip lembaga lain, atau rekaman yang tidak jelas asalnya, tampil seolah dokumentasi Amal Sholeh.
- Suara asli klip terputar dua kali, atau menenggelamkan narasi.
- Daftar program jadi lambat atau gagal total karena video: galat video tidak boleh menghapus daftar foto.

## Pendekatan yang ditimbang

1. **Klip penuh (dipilih).** Difund mendaftar video dan memberi tautan aliran; agen memotong klip dengan ffmpeg
   dan template memutarnya sebagai adegan. Gerakan asli terjaga. Biaya: perubahan di Drive, API, panduan, dan kit.
2. **Gambar diam dari klip.** Agen hanya mengambil frame dari klip lalu memakainya seperti foto. Lebih sedikit
   perubahan di template, tetapi gerakan, nilai utama klip, hilang. Ditolak.
3. **Pemilik mengekspor frame sendiri ke folder.** Tanpa perubahan kode, tetapi menambah kerja manual tiap program
   dan sama-sama kehilangan gerakan. Ditolak.

## Keputusan cara membangun (panggilan Claude, bisa dikoreksi)

- Daftar foto dan video dibaca dalam satu fungsi yang membaca daftar subfolder sekali (`daftarAsetKonten`),
  menggantikan `daftarFotoKonten`.
- Jenis video: `video/mp4` dan `video/quicktime`. Durasi dari `videoMediaMetadata.durationMillis` Drive; `null`
  bila belum ada.
- Rute `/api/berkas/video/<id>` menaikkan batas `video/mp4` ke 200 MB dan menerima `video/quicktime` 200 MB.
- Kit mendapat dua skrip: `lembar_klip.py` (info klip, lembar frame per detik, deteksi duplikat) dan
  `potong_klip.sh` (potong rentang, ubah ke H.264 30 fps tanpa suara, suara asli terpisah sebagai WAV bila ada).
- Template memakai `OffthreadVideo` dari `remotion` (frame diambil ffmpeg Remotion, tidak bergantung codec Chromium),
  selalu `muted`; komponen `Klip` dan `KlipVO` diekspor dari `Iklan.tsx` supaya `tsc` tidak menolak komponen yang
  belum dipakai template contoh.
- Paket video menerima `fotoDipakai` sampai 20 item (foto dan klip); label di halaman tugas menjadi "Foto dan klip
  asli dipakai". Konten gambar tetap 10.

## Diserahkan ke pembangun

Nama variabel dan pesan galat di luar yang disebut di atas, susunan lembar frame, dan isi uji, selama mengikuti
pola kode yang ada.
