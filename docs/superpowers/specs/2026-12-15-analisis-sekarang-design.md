# Tombol "Analisis sekarang" dan pengingat hari ke-4

Status: menunggu persetujuan pemilik (2026-12-15). Rancangan pendek untuk perubahan kecil sampai menengah.

## 1. Maksud

Iklan baru paling berguna dibaca di hari ke-4. Contoh: iklan dibuat Selasa, bacaan yang berguna ada di Jumat. Laporan analisis mingguan baru terbit Senin, terlambat tiga hari. Periode Senin–Minggu juga tidak cocok untuk iklan baru: laporan 14 Des 2026 membandingkan dengan pekan yang nol semua, dan kampanye barunya baru tayang sekitar 9 jam.

Pemilik meminta dua hal, dan memilih keduanya (pilihan "tombol dan pengingat di halaman"):

1. Tombol "Analisis sekarang" di halaman Laporan analisis untuk menjalankan agen analis kapan saja.
2. Pengingat di halaman yang menunjukkan program mana yang iklannya sudah hari ke-4 dan belum dianalisis.

## 2. Tujuan, bukan tujuan

Tujuan:
- Pemilik bisa memicu analisis sendiri, untuk satu program atau semua program aktif, dengan periode yang sesuai umur iklan.
- Pemilik tidak perlu menghitung hari: halaman memberi tahu.
- Tidak ada biaya API. Yang terpakai kuota langganan Claude pemilik, seperti tugas terjadwal yang sudah ada.

Bukan tujuan:
- Analisis otomatis di hari ke-4. Ditolak pemilik: iklan yang dijeda atau diedit bisa memicu analisis yang tidak perlu dan memakai kuota.
- Difund menganalisis sendiri lewat API Claude.
- Mengubah jadwal atau isi tugas "Analisis mingguan Difund" dan "Pekerja Difund".

Anti-tujuan (dianggap gagal walau jalan): kunci pemicu bocor ke browser atau log; satu klik ganda memakai kuota dua kali; halaman Laporan menjadi lambat atau error karena pengingat.

## 3. Yang dilihat pemilik

**Tombol.** Di samping judul halaman Laporan analisis, hanya terlihat oleh pemilik. Klik membuka pilihan kecil:
- Program: satu program, atau semua program aktif.
- Periode:
  - **Sejak iklan tayang** (bawaan; hanya untuk satu program, karena tiap program punya tanggal tayang sendiri);
  - **7 hari terakhir** (sama dengan periode laporan Senin: tujuh hari sampai kemarin). Koreksi 2026-12-15: sebelumnya tertulis juga "pekan penuh terakhir", padahal laporan mingguan memang 7 hari sampai kemarin, jadi dua pilihan itu sama dan digabung.

Setelah dikirim, halaman menampilkan "Analisis berjalan, sekitar 2–3 menit" beserta tautan ke sesinya. Laporan muncul di daftar setelah halaman dimuat ulang. Tombol dengan pilihan yang sama nonaktif 10 menit setelah klik.

**Pengingat.** Di atas daftar laporan, satu baris per program, misalnya: "Sedekah Rutin Subuh: iklan hari ke-4, belum dianalisis [Analisis sekarang]". Tombol di baris itu mengirim program tersebut dengan periode "sejak iklan tayang".

**Judul laporan.** "Analisis hari ke-4 <program> <d MMM>–<d MMM yyyy>" untuk periode sejak tayang, dan "Analisis sesuai permintaan <program> <d MMM>–<d MMM yyyy>" untuk yang lain. Tanpa kolom baru di tab Laporan; pembeda ada di judul.

## 4. Keputusan cara membuatnya (pilihan saya, bisa dikoreksi)

- **Tugas terjadwal baru "Analisis sesuai permintaan"** di environment "Difund agen", tanpa jadwal, dengan pemicu API. Tugas mingguan dan Pekerja tidak disentuh. Kunci pemicu hanya berlaku untuk tugas ini dan tidak bisa membaca apa pun. Tugas baru tidak butuh konektor.
- **Difund memanggil pemicu itu** dari server (aksi server, hanya pemilik): `POST https://api.anthropic.com/v1/claude_code/routines/<id>/fire` dengan header `Authorization: Bearer <kunci>`, `anthropic-version`, dan `anthropic-beta: experimental-cc-routine-2026-04-01`, body `{"text": "<JSON>"}`. Jawaban berisi alamat sesi.
- **Variabel Coolify baru**, keduanya opsional: `ANALISIS_TRIGGER_ID` dan `ANALISIS_TRIGGER_TOKEN`. Bila kosong, tombol nonaktif dengan penjelasan. Isi kunci tidak pernah dicatat, ditulis ke log, atau dikirim ke browser.
- **Isi `text` dibuat server**, bukan dari ketikan bebas: `{ program: <id>|"semua", periode, dari, sampai }`. Server memvalidasi pilihan dan menghitung tanggalnya; agen tidak menghitung.
- **Panduan agen** mendapat bagian "Analisis sesuai permintaan". Teks pemicu dibungkus sebagai data tak tepercaya, jadi instruksi tugas harus menyebut bloknya secara eksplisit, dan agen memakainya hanya sebagai parameter. Agen memeriksa program ada dan aktif serta tanggal masuk akal, lalu menjalankan langkah analisis mingguan dengan periode itu dan aturan isi yang sama.
- **Periode "sejak iklan tayang":** `dari` = tanggal dibuat iklan aktif paling baru di program itu, `sampai` = kemarin. Pembanding = rentang sama panjang sebelumnya; bila nol, laporan menyebutnya. Bila `dari` setelah `sampai` (iklan dibuat hari ini), permintaan ditolak dengan pesan jelas.
- **Aturan pengingat:** program aktif punya iklan berstatus aktif dengan umur 4–7 hari (hari ini dikurangi tanggal dibuat, ditambah 1, WIB) dan tidak ada laporan program itu yang `sampai`-nya sama dengan atau setelah tanggal dibuat ditambah 2 hari (itu kemarin pada hari ke-4). Koreksi 2026-12-15: sebelumnya tertulis "setelah", yang membuat pengingat bertahan sehari lebih lama dari maksud. Lewat hari ke-7 pengingat hilang karena laporan Senin sudah menutupinya. Tanggal dibuat diambil dari Meta (`created_time`), lewat pemuat yang sama dengan halaman Pantau.
- **Batas klik ganda:** 10 menit per kombinasi program dan periode (program lain tidak ikut terkunci), disimpan di memori server (hilang saat redeploy), dan hanya dicatat bila pemicu berhasil. Cadangannya batas Anthropic, 30 pemicu per jam per tugas.

## 5. Pendekatan yang dipertimbangkan

- **A. Pemicu API pada tugas terjadwal (dipilih).** Cepat (sesi mulai segera), memakai kuota langganan, perubahan di Difund kecil. Kekurangan: fitur masih eksperimental (bentuk permintaan bisa berubah), satu kunci rahasia baru, dan tidak ada tanda selesai ke Difund selain laporan yang muncul.
- **B. Antrean permintaan di Difund, dibaca agen terjadwal.** Tanpa kunci baru. Kekurangan: Pekerja hanya jalan tiga kali sehari, jadi jeda bisa berjam-jam, dan tiap pemeriksaan memakai kuota walau tidak ada permintaan. Ditolak karena soal utamanya justru waktu.
- **C. Difund menganalisis sendiri lewat API Claude.** Hasil langsung. Kekurangan: biaya API, kunci API baru, dan kode analisis yang harus ditulis ulang di Difund. Ditolak.

## 6. Batasan dan risiko

- Pemicu API berstatus eksperimental. Bila bentuknya berubah, tombol menampilkan galat; jadwal mingguan tetap jalan.
- Kunci pemicu tampil sekali saat dibuat di claude.ai, harus langsung disalin ke Coolify.
- Setiap klik memakai kuota satu analisis penuh.
- Pengingat memanggil Meta saat halaman dimuat; bila gagal atau lambat, pengingat tidak ditampilkan dan daftar laporan tetap muncul.

## 7. Penyiapan oleh pemilik setelah dipasang

1. Buat tugas terjadwal "Analisis sesuai permintaan" (saya yang membuatnya bila pemilik mengizinkan), lalu tambahkan pemicu API di claude.ai dan salin kuncinya.
2. Isi `ANALISIS_TRIGGER_ID` dan `ANALISIS_TRIGGER_TOKEN` di Coolify, lalu Redeploy.
3. Coba sekali dari tombol, periksa laporan muncul dengan judul yang benar.

## 8. Diserahkan ke pembangun

- Aturan duplikat laporan di `POST /api/agen/laporan` untuk periode yang sama, dan bagaimana permintaan ulang diperlakukan.
- Pesan galat untuk 400, 401, 404, 429 (sertakan `Retry-After`), dan 5xx dari pemicu.
- Teks pengingat untuk program dengan lebih dari satu iklan baru.
- Pembaruan `docs/agen-setup.md` dengan bagian pemicu ini.
