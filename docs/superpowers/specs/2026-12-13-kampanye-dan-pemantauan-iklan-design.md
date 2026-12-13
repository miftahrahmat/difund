# Kampanye baru dan pemantauan iklan oleh agen

Status: disetujui pemilik 2026-12-13.

Melanjutkan:
- `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md` (ruang kerja agen, tugas, aksi Meta);
- `docs/superpowers/specs/2026-12-11-difund-dashboard-design.md` (spesifikasi awal).

Aturan di kedua dokumen itu tetap berlaku kecuali disebut lain di sini. Bagian yang digantikan:

> "Agen tidak pernah mengubah Meta" (panduan agen, bagian "Peranmu" dan "Menyiapkan aksi Meta").

Aturan ini diganti dengan **perubahan kecil langsung** di bagian 5. Perubahan lain tetap lewat persetujuan pemilik.

Penanda **[keputusan pembuat desain]** berarti bagian itu usulan saya, bukan keputusan pemilik. Pemilik bisa mengubahnya saat membaca.

Proyek video (agen membuat atau mengedit video) dirancang terpisah setelah ini. Pemilik menetapkan bahwa **satu kampanye boleh berisi campuran video dan gambar**. Karena itu, entri `iklan` di kampanye baru dirancang tidak terikat jenis materi (lihat 4.2). Proyek ini hanya membangun jalur gambar; jalur video ditambahkan proyek video tanpa mengubah bentuk rincian.

## 1. Maksud dan alasannya

Saat ini pengelola iklan sudah bisa beberapa hal:
- menaruh **satu** iklan bergambar di ad set yang ada;
- membuat ad set baru di kampanye yang ada;
- menyusun rencana jeda iklan, ubah anggaran, dan ubah target.

Pengelola iklan belum bisa:
- membuat kampanye baru;
- mengisi beberapa variasi iklan sekaligus;
- melihat lagi iklan setelah tayang.

Pemilik ingin agen bisa **menyiapkan iklan baru lengkap (kampanye, ad set, iklan) yang menghasilkan performa terbaik**. Ukurannya adalah biaya per donasi yang paling rendah. Itu dicapai dengan tiga hal yang bisa dikendalikan agen:

1. **Susunan yang memberi Meta ruang belajar.** Sedikit ad set, target luas, anggaran di tingkat kampanye, dan anggaran cukup untuk mendapat hasil yang berarti per pekan.
2. **Beberapa variasi materi sekaligus**, supaya Meta dan agen bisa menemukan pemenang.
3. **Pemantauan setelah tayang.** Agen membaca hasil tiap hari, menjeda yang kalah, dan memberi anggaran lebih ke yang menang.

Tidak ada pengaturan yang menjamin menang lelang. Lelang Meta menilai tawaran, perkiraan peluang orang bertindak, dan kualitas iklan. Rancangan ini menaikkan peluang lewat ketiga hal di atas, bukan lewat trik tawaran.

Keputusan pemilik dalam percakapan:
- Agen ikut memantau dan mengusulkan perubahan setelah iklan tayang.
- **Perubahan kecil dijalankan langsung oleh agen, perubahan besar tetap minta izin** (pilihan B).
- **Cara membangun: agen memantau, Difund menjaga batas** (cara 1). Batas perubahan langsung diperiksa di kode Difund, bukan hanya ditulis di panduan agen. Bila agen keliru, Difund yang menolak.

## 2. Tujuan, bukan tujuan, dan yang harus dihindari

### Tujuan

- Jenis tugas baru `kampanye baru`. Isinya satu kampanye baru beserta 1–3 ad set dan beberapa iklan (variasi materi). Dibuat PAUSED oleh tombol **Siapkan di Meta**, lalu tayang lewat **Tayangkan**, sama seperti `iklan baru` sekarang.
- Kampanye yang dibuat lewat Difund otomatis tercatat sebagai kampanye program. Dengan begitu laporan, bahan analisis, dan pemantauan langsung mencakupnya.
- Agen memantau semua kampanye program sekali sehari, dari data per iklan, ad set, dan kampanye.
- Perubahan kecil dijalankan langsung lewat endpoint baru. Difund memeriksa batasnya sebelum menyentuh Meta. Setiap perubahan dicatat, terlihat di Difund, dan bisa dibatalkan pemilik dengan satu tombol.
- Perubahan besar menjadi tugas biasa (`jeda iklan`, `ubah anggaran`, `ubah target`, `iklan baru`, `kampanye baru`) yang menunggu persetujuan.

### Bukan tujuan (sekarang)

- Membuat, menyimpan, dan mengunggah video ke Meta. Itu proyek video berikutnya. Di sini hanya disiapkan tempatnya: entri iklan yang menunjuk tugas `konten video` ditolak 400 "Konten video belum didukung" sampai proyek video selesai.
- Tawaran dengan batas biaya (cost cap, bid cap) atau ROAS. Kampanye baru selalu memakai **biaya terendah** (lowest cost, tanpa batas).
- Minat, lookalike, dan audiens khusus. Target tetap luas (lokasi, umur, gender, penempatan), seperti ad set baru sekarang.
- Tujuan kampanye selain Sales (`OUTCOME_SALES`) dengan piksel dan event konversi program.
- Pemantauan lebih sering dari sekali sehari, dan jadwal otomatis di server Difund.
- Mengubah angka batas (20%, 3 hari) dari layar Pengaturan. Batas ditanam di kode.

### Yang harus dihindari (gagal walau jalan)

- **Belanja melewati budget program** karena perubahan langsung.
- Agen menyentuh kampanye, ad set, atau iklan yang **bukan milik program**.
- **Bolak-balik**: iklan dijeda lalu dinyalakan lagi, atau anggaran naik-turun tiap hari. Agen tidak pernah menyalakan kembali apa pun secara langsung.
- Agen menilai iklan yang **masih belajar**: baru 1–2 hari, atau belanjanya terlalu kecil untuk dinilai.
- Agen bertindak di atas **data hasil yang tidak bisa dipercaya**, misalnya saat piksel salah hitung seperti kasus Purchase sebelum pembayaran lunas.
- Perubahan langsung yang **tidak terlihat** oleh pemilik, atau tidak bisa dibatalkan.

## 3. Batasan

- Kunci Meta ada di server (`META_ACCESS_TOKEN`). Semua tulisan ke Meta dijalankan Difund, bukan sesi agen. Sesi agen hanya bisa menjangkau indit.amalsholeh.com.
- Data disimpan di Google Sheets: spreadsheet konfigurasi (tab `Kampanye`, `Log`, dan lain-lain) dan tab `AksiMeta` yang sudah ada.
- Donasi Metabase tidak bisa dipecah per iklan. Penilaian per iklan memakai **hasil Meta** (`metaResultActionType` program, misalnya Purchase dari piksel). Donasi Metabase hanya dipakai untuk memeriksa apakah hasil Meta bisa dipercaya (bagian 6.3).
- Sesi Pekerja jalan tiga kali sehari (07.46, 12.46, 18.46 WIB). Pemantauan memakai sesi itu, bukan jadwal baru.
- Program tidak punya tanggal selesai. "Sisa budget" = budget iklan program dikurangi biaya sejak tanggal mulai iklan (`hitungBudget`).

## 4. Kampanye baru

### 4.1 Alur

1. Rapat atau analisis memutuskan "buat kampanye baru untuk …". Pekerja membuat sub-tugas seperti sekarang: `brief`, lalu `copy`, lalu **beberapa** `konten gambar`, lalu `kampanye baru` (peran `pengelola iklan`).
2. **Variasi materi** = beberapa tugas `konten gambar` di induk yang sama. Satu tugas per varian copy (Varian A, B, C dari tugas `copy`), dan isi tiap tugas menyebut varian yang dipakai. Pemilik menyetujui tiap tugas konten seperti biasa. **[keputusan pembuat desain]** Alasannya: tanpa perubahan di alur konten, desainer, atau kartu konten. Biayanya: pemilik menyetujui 2–4 kartu, bukan satu.
3. Tugas `kampanye baru` dikerjakan setelah **minimal dua** tugas konten (`konten gambar`, nanti juga `konten video`) di induk itu disetujui. Konten yang belum disetujui tidak ikut. Tugas tetap `antre` sampai minimal dua disetujui.
4. Agen mengirim rencana lewat `POST /api/agen/tugas/<id>/aksi`, lalu mengajukan `menunggu persetujuan`.
5. Pemilik membuka kartu, lalu menekan **Siapkan di Meta**. Difund membuat semuanya PAUSED:
   - kampanye;
   - ad set (satu per entri);
   - creative;
   - iklan: setiap konten di setiap ad set.
   
   Setelah itu Difund mencatat kampanye baru ke tab `Kampanye` program.
6. Pemilik menekan **Tayangkan**. Kampanye, semua ad set, dan semua iklannya menjadi ACTIVE.

### 4.2 Rincian aksi `kampanye baru`

```json
{
  "kampanye": {
    "nama": "Sedekah Subuh · Uji materi Des 2026",
    "anggaranHarian": 300000,
    "acuanAdsetId": "120250495092020339",
    "alasan": "CPR 30 hari Rp24.800; Rp300.000/hari ≈ 12 hasil/hari ≈ 85/pekan."
  },
  "adset": [
    { "nama": "Sedekah Subuh · Luas 25–54", "umurMin": 25, "umurMaks": 54, "gender": "semua", "penempatan": "otomatis" }
  ],
  "iklan": [
    { "kontenTugasId": "tgs_1a2b3c4d", "versi": 2, "namaIklan": "Sedekah Subuh · Varian A · v2", "cta": "LEARN_MORE" },
    { "kontenTugasId": "tgs_5e6f7a8b", "versi": 1, "namaIklan": "Sedekah Subuh · Varian B · v1", "cta": "LEARN_MORE" }
  ],
  "urlTujuan": ""
}
```

**Kampanye:**
- Objective `OUTCOME_SALES`.
- Anggaran harian di tingkat kampanye (Advantage campaign budget), dalam rupiah penuh.
- Strategi tawaran `LOWEST_COST_WITHOUT_CAP`.
- Kategori iklan khusus: tidak ada.
- Status PAUSED.

**`acuanAdsetId`:**
- Ad set milik program, di kampanye mana pun yang terdaftar untuk program.
- Disalin darinya: tujuan optimasi, `promoted_object` (piksel dan event), atribusi, `billing_event`, `destination_type`, dan lokasi atau bahasa target. Caranya sama dengan `susunFormAdset` sekarang.
- Objective kampanye acuan harus `OUTCOME_SALES`. Kalau tidak, ditolak 400.

**`adset`:**
- 1–3 entri, masing-masing dengan `nama`, `umurMin`, `umurMaks`, `gender`, dan `penempatan`. Aturannya sama dengan `adsetBaru` sekarang.
- Ad set tidak punya anggaran sendiri.

**`iklan`:**
- 2–6 entri. Tiap entri berisi:
  - `kontenTugasId` dan `versi`: tugas `konten gambar` program ini yang `disetujui`, dengan versi terbaru. Aturannya sama dengan `iklan baru`.
  - `namaIklan`.
  - `cta`: `LEARN_MORE` sebagai bawaan untuk kampanye Sales, mengikuti pengalaman CTA yang ditolak Meta.
- `kontenTugasId` tidak boleh ganda.
- **Campuran materi.** Satu kampanye boleh berisi iklan gambar dan video sekaligus. Jenis materi ditentukan oleh jenis tugas yang ditunjuk `kontenTugasId` (`konten gambar` atau `konten video`), bukan oleh isian terpisah. Pembuatan creative dipilih per entri menurut jenis itu. Validasi, Siapkan, kartu, dan `MetaIds` per entri disusun supaya jalur video bisa ditambah tanpa mengubah bentuk rincian. **[keputusan pembuat desain]**
- Setiap entri iklan dibuat di **setiap** ad set. Contohnya, 2 ad set × 3 iklan menghasilkan 6 iklan di Meta. **[keputusan pembuat desain]** Alasannya: tiap segmen mendapat semua variasi, dan Meta memilih yang terbaik per segmen.

**`urlTujuan`:** opsional, aturannya sama dengan `iklan baru`.

**Batas anggaran saat validasi** (selain aturan di atas):
- `anggaranHarian` kampanye baru ditambah anggaran harian semua kampanye dan ad set program yang sedang ACTIVE, dikali 14, tidak boleh lebih dari sisa budget program. Kalau lebih, ditolak 400 dengan angka sisa budget. **[keputusan pembuat desain]** Program tidak punya tanggal selesai, jadi 14 hari dipakai sebagai cadangan minimal. Bila budget program belum diisi, aksi ditolak 400 "Isi budget iklan program dulu".
- `anggaranHarian` minimal Rp 50.000 per ad set. **[keputusan pembuat desain]** Di bawah itu, Meta biasanya tidak keluar dari fase belajar.

### 4.3 Siapkan dan Tayangkan

**Siapkan** membuat objek berurutan:
1. kampanye;
2. ad set;
3. gambar dan creative per konten;
4. iklan.

Setiap ID yang terbentuk langsung disimpan di `meta` aksi, seperti `iklan baru` sekarang (`MetaIds`). Akibatnya, bila langkah ke-n gagal lalu pemilik menekan Siapkan lagi, objek yang sudah ada tidak dibuat ulang.

Setelah semua objek ada, Siapkan menambah baris `{ programId, metaCampaignId, nama }` ke tab `Kampanye`. Langkah ini idempoten: tidak menambah bila ID sudah ada.

**Tayangkan** mengubah status menjadi ACTIVE dengan urutan:
1. iklan;
2. ad set;
3. kampanye terakhir.

Alasannya, supaya tidak ada belanja sebelum semua siap.

Kartu tugas `kampanye baru` menampilkan:
- kampanye, anggaran harian, dan perkiraan biaya 14 hari terhadap sisa budget program;
- tiap ad set beserta targetnya;
- pratinjau tiap konten (gambar feed dan story) dengan nama iklannya;
- alasan dari agen.

### 4.4 Cara agen menyusun kampanye (panduan)

- **Jumlah ad set.** Satu ad set luas lebih dulu. Tambah ad set kedua atau ketiga hanya bila brief atau keputusan rapat menyebut segmen yang jelas berbeda, misalnya pria 25–44 dan wanita 35–54. Lebih dari satu ad set di anggaran kampanye yang kecil memecah data belajar.
- **Penempatan.** `otomatis` sebagai bawaan. Konten gambar 4:5 tidak cocok untuk Reels atau Stories bila tidak ada versi 9:16. Bila hanya ada satu ukuran, batasi penempatan ke Feed.
- **Anggaran.**
  - Target ≈ 50 hasil per pekan per ad set: `anggaranHarian ≈ CPR 30 hari program × 50 ÷ 7 × jumlah ad set`.
  - Bila itu melewati batas budget (4.2), turunkan, pakai satu ad set, dan tulis di `alasan` bahwa fase belajar akan lebih lama.
- **Variasi.**
  - 2–4 iklan.
  - Tiap iklan berbeda hook atau sudut copy, bukan hanya warna.
  - Nama iklan memuat varian.
- **Kampanye lama** program yang sudah ada tidak diubah oleh tugas ini. Bila kampanye lama sebaiknya dijeda, buat tugas `jeda iklan` terpisah.

## 5. Perubahan kecil langsung

### 5.1 Yang boleh langsung

Hanya dua jenis, dan hanya bila pemilik menyalakan **"Agen boleh mengubah iklan langsung"** untuk program itu di Pengaturan. Bawaannya mati. **[keputusan pembuat desain]** Pemilik menyalakannya sendiri setelah membaca aturan ini, per program.

1. **Jeda iklan.**
   - Hanya di level **iklan (ad)**.
   - Iklan milik kampanye program dan sedang ACTIVE.
   - Tidak boleh menjeda iklan ACTIVE terakhir di ad set itu. Menjeda ad set atau kampanye tetap lewat tugas `jeda iklan`. **[keputusan pembuat desain]** Menjeda iklan terakhir sama dengan menghentikan ad set.
2. **Ubah anggaran harian, naik atau turun, paling banyak 20%.**
   - Di tempat anggaran berada: kampanye bila anggaran kampanye, ad set bila anggaran per ad set (`tempatAnggaran`).
   - Objek milik program dan sedang ACTIVE.
   - Perubahan maksimal 20% dari anggaran harian sekarang yang dibaca dari Meta saat itu. Pembulatan ke bawah ke ribuan rupiah.
   - Objek yang sama tidak boleh diubah anggarannya (langsung atau lewat tugas yang dijalankan Difund) dalam 72 jam terakhir. Sumbernya catatan Difund (5.3 dan `AksiMeta` yang `selesai`).
   - Bila naik: jumlah anggaran harian semua objek ACTIVE program **setelah** perubahan, dikali 14, tidak boleh lebih dari sisa budget program. Bila budget program belum diisi, kenaikan langsung ditolak. Penurunan tetap boleh.
   - **[keputusan pembuat desain]** Penurunan sampai 20% juga langsung. Penurunan mengurangi belanja, sehingga aman, dan simetris dengan kenaikan. Di percakapan disebut "menaikkan anggaran pemenang"; penurunan ditambahkan di sini.

Selain itu semuanya **ditolak 403** dengan pesan "Perubahan ini perlu persetujuan pemilik: kirim usulan <jenis>" (lihat 6.4). Termasuk di dalamnya:
- menyalakan kembali (ACTIVE) apa pun;
- jeda ad set atau kampanye;
- anggaran berubah lebih dari 20%;
- target;
- program yang belum menyalakan izin.

### 5.2 Endpoint

`POST /api/agen/program/<id>/perubahan` (Bearer `AGENT_TOKEN`):

```json
{ "jenis": "jeda", "adId": "120250…", "alasan": "CPR 7 hari Rp61.000 (2,4× rata-rata ad set), belanja Rp183.000." }
{ "jenis": "anggaran", "level": "campaign", "targetId": "120250…", "anggaranHarianBaru": 360000, "alasan": "CPR 7 hari Rp18.900 (0,76× target), anggaran habis tiap hari." }
```

Urutan kerja Difund:
1. Periksa semua batas di 5.1 dengan membaca Meta (GET).
2. Bila lolos, tulis ke Meta.
3. Catat (5.3), lalu balas 201 `{ "perubahan": {...} }`.

Kode galat:
- **400:** rincian salah.
- **403:** di luar batas atau izin mati. Pesannya menyebut batas mana.
- **409:** batas 72 jam. Pesannya menyebut kapan boleh lagi.
- **502:** Meta gagal dibaca atau ditulis. Tidak ada yang berubah, perubahan dicatat sebagai `gagal`, atau hasilnya tidak pasti dan dicatat sebagai `belum pasti`.

`alasan` wajib diisi, dengan angka, dan dijaga dari data pribadi seperti aksi lain.

`GET /api/agen/program/<id>/perubahan?sejak=<yyyy-mm-dd>` mengembalikan daftar perubahan langsung, supaya agen tahu apa yang sudah ia lakukan.

### 5.3 Catatan dan pembatalan

Tab baru `PerubahanAgen` di spreadsheet konfigurasi berisi:
- `id`, `programId`, `waktu`;
- `jenis` (`jeda` atau `anggaran`), `level`, `targetId`, `namaTarget`;
- `sebelum` dan `sesudah` (status atau anggaran);
- `alasan`;
- `status` (`berhasil`, `gagal`, `dibatalkan`, `belum pasti`) dan `pesan`.

**[keputusan pembuat, tinjauan akhir]** Baris dicatat `belum pasti` sebelum Difund menulis ke Meta. Bila Meta menjawab jelas, baris menjadi `berhasil` atau `gagal`. Bila jawabannya tidak jelas (waktu habis, jaringan, kode 1/2), Difund membaca Meta lagi; bila bacaan itu pun gagal, baris tetap `belum pasti`. Baris `belum pasti` dihitung dalam batas 72 jam, dan boleh dibatalkan bila keadaan Meta sama dengan `sesudah`. Tujuannya: perubahan yang mungkin sudah terjadi di Meta tidak pernah lolos dari batas 72 jam.

Di Difund, halaman program dan beranda menampilkan **"Perubahan oleh agen"** untuk 14 hari terakhir. Isinya waktu, apa yang berubah dari dan menjadi apa, dan alasan. Tiap baris `berhasil` punya tombol **Batalkan** (hanya pemilik yang login):
- jeda dibatalkan dengan menyalakan iklan itu lagi;
- anggaran dibatalkan dengan mengembalikan nilai `sebelum`.

Pembatalan tidak terkena batas 72 jam dan dicatat di baris yang sama (`dibatalkan`). Bila keadaan Meta sekarang sudah tidak sama dengan `sesudah`, misalnya anggaran sudah diubah lagi oleh orang lain, Batalkan menolak dengan pesan dan tidak menulis apa pun.

Pemberitahuan:
- Agen menyebut setiap perubahan langsung di ringkasan akhir sesi Pekerja, yang sudah dikirim sebagai notifikasi.
- Setiap perubahan langsung juga ditulis ke tab `Log` (jenis `meta`), supaya muncul di beranda bersama log lain.

## 6. Pemantauan harian

### 6.1 Kapan

Sekali sehari per program, di sesi Pekerja pertama hari itu yang berhasil memantau. Biasanya sesi 07.46 WIB, saat data kemarin sudah lengkap.

Caranya:
- Setelah selesai memantau satu program, agen mengirim `POST /api/agen/program/<id>/pantau` dengan ringkasan singkat. Difund menyimpannya sebagai entri tab `Log` berjenis baru `pantau`.
- `GET …/pantau` mengembalikan `terakhirDipantau`, yaitu waktu entri `pantau` terakhir program itu.
- Sesi siang dan sore melewati program yang `terakhirDipantau`-nya sudah hari ini (WIB). Bila sesi pagi gagal, sesi siang mengejarnya.

**[keputusan pembuat desain]**

### 6.2 Data

`GET /api/agen/program/<id>/pantau` memberi untuk tiap kampanye program yang ACTIVE:
- **Kampanye:** status, tempat dan besar anggaran harian, tanggal dibuat.
- **Ad set:** status, anggaran bila ada, tanggal dibuat.
- **Iklan:** status, tanggal dibuat, ID tugas konten bila dibuat lewat Difund.
- **Angka per objek** untuk 3 hari, 7 hari, dan sejak dibuat:
  - belanja, hasil (sesuai `metaResultActionType`), CPR;
  - frekuensi, CTR tautan;
  - peringkat kualitas.
- **Perubahan terakhir** oleh Difund (langsung atau tugas) per objek, dengan waktu.
- **Program:** sisa budget; CPR 30 hari dan donasi Metabase 7 hari beserta hasil Meta 7 hari, untuk pemeriksaan 6.3.

Data dibaca langsung dari Meta (insights per iklan, seperti `fetchAdPerf`) dan dari Sheets. 502 bila Meta gagal dibaca.

### 6.3 Aturan penilaian (panduan agen)

Angka di bawah adalah aturan panduan. Agen boleh lebih hati-hati, tidak boleh lebih berani. Yang dijaga kode hanya batas di 5.1. **[keputusan pembuat desain]** untuk semua angka di bagian ini.

- **Target CPR** program = CPR 30 hari program.
- **Masih belajar, jangan dinilai:** iklan atau ad set berumur kurang dari 3 hari, atau belanja sejak dibuat kurang dari 2× target CPR.
- **Data tidak bisa dipercaya, jangan ubah apa pun langsung.** Kolom `transaksi` Metabase menghitung donasi `paid` program dari semua jalur, termasuk yang bukan dari iklan. Karena itu pemeriksaannya satu arah:
  - **Piksel menghitung lebih:** hasil Meta 7 hari lebih dari 1,2× `transaksi` 7 hari. Iklan tidak mungkin menghasilkan lebih banyak donasi lunas daripada seluruh donasi lunas program.
  - **Piksel mati:** hasil Meta 0 dalam 3 hari padahal belanja 3 hari ≥ 3× target CPR dan `transaksi` 3 hari > 0.
  
  Bila salah satunya terjadi, tulis di ringkasan akhir sesi dengan angkanya dan di catatan `pantau`. Jangan buat tugas: pemeriksaan pelacakan adalah pekerjaan pemilik, bukan agen. **[keputusan pembuat desain]** `…/pantau` menyertakan `transaksi` Metabase 3 dan 7 hari beserta hasil Meta untuk periode yang sama.
- **Kalah, jeda langsung:** salah satu dari:
  - CPR 7 hari lebih dari 1,5× rata-rata CPR iklan lain di ad set yang sama;
  - belanja sejak dibuat ≥ 3× target CPR tanpa hasil.
  
  Iklan terakhir di ad set tidak boleh dijeda langsung: buat tugas `jeda iklan` di level ad set bila ad set itu kalah.
- **Menang, naikkan anggaran langsung sampai 20%:** CPR 7 hari ≤ 0,8× target, minimal 10 hasil dalam 7 hari, dan belanja 3 hari terakhir ≥ 90% anggaran (anggaran memang habis).
- **Boros, turunkan langsung sampai 20%:** CPR 7 hari ≥ 1,3× target, dan tidak ada iklan di dalamnya yang memenuhi syarat menang.
- **Lelah materi, usulkan keputusan:** frekuensi 7 hari > 3,5 dan CTR tautan 7 hari turun ≥ 30% dari 7 hari sebelumnya. Kirim keputusan "Materi baru untuk <kampanye>" (6.4), berisi angka dan rencana `brief`, `copy`, `konten gambar`, `iklan baru` atau `kampanye baru`.
- **Perlu izin, kirim usulan (6.4):**
  - ubah target;
  - jeda ad set atau kampanye;
  - anggaran berubah lebih dari 20%;
  - menyalakan kembali sesuatu.
  
  Setiap usulan berisi angka dan alasannya. Kampanye baru selalu lewat keputusan, karena butuh materi baru.
- Paling banyak **satu** perubahan langsung per objek per hari, dan agen tidak menyentuh objek yang diubah Difund dalam 72 jam terakhir (meski Difund juga menolaknya).

### 6.4 Cara agen meminta izin

Sekarang tugas tingkat atas hanya lahir dari keputusan rapat yang dikonfirmasi pemilik, dan agen hanya bisa membuat sub-tugas. Pemantauan butuh dua jalan baru. **[keputusan pembuat desain]** untuk keduanya.

**Usulan aksi (satu kali persetujuan)** dipakai untuk perubahan besar pada objek yang sudah ada: `jeda iklan` (ad set atau kampanye), `ubah anggaran` lebih dari 20%, `ubah target`, dan menyalakan kembali.

Endpoint: `POST /api/agen/program/<id>/usulan`, dengan body `{ "jenis", "judul", "aksi": { …rincian seperti POST …/aksi… } }`. Untuk menyalakan kembali, `jenis` adalah `jeda iklan` dengan `"nyalakan": true` di rincian. Ini perluasan kecil jenis `jeda iklan`: Jalankan mengubah status ke ACTIVE, bukan PAUSED.

Difund menangani usulan dengan:
1. memvalidasi rincian dengan aturan aksi yang sama;
2. membuat tugas tingkat atas berperan `pengelola iklan` dengan `keputusanId` kosong dan sumber "pemantauan", plus aksinya, langsung berstatus `menunggu persetujuan`.

Pemilik cukup menekan Setujui atau Jalankan di kartu. Tidak ada keputusan yang perlu dikonfirmasi lebih dulu.

Pencegah dobel: ditolak 409 "Usulan untuk objek ini masih menunggu" bila sudah ada tugas Meta program yang belum `disetujui` atau `dibatalkan` dengan target yang sama (`targetId` atau `adsetId`). Akibatnya, pemantauan pagi berikutnya tidak membuat tugas ganda.

**Keputusan dari pemantauan (dua kali persetujuan)** dipakai untuk pekerjaan yang butuh materi baru: materi baru karena lelah, atau kampanye baru.

Agen memakai `POST /api/agen/keputusan` yang sudah ada dengan `rapatId` `pemantauan-<yyyy-mm-dd>`. Pemilik mengonfirmasinya di Difund seperti keputusan rapat. Setelah itu tugas dibuat dari `rencana`, lalu Pekerja mengerjakannya seperti biasa.

Halaman keputusan menampilkan keputusan seperti itu dengan label "Dari pemantauan iklan", bukan tautan rapat. Pencegah dobel memakai 409 yang sudah ada ("Keputusan ini sudah ada") ditambah aturan panduan: jangan kirim bila ada keputusan berstatus `usulan` untuk kampanye yang sama.

### 6.5 Ringkasan

Akhir sesi Pekerja menambah bagian **"Pemantauan iklan"**. Isinya:
- perubahan langsung (berhasil dan ditolak, beserta pesannya);
- tugas yang dibuat;
- iklan yang masih belajar;
- program yang datanya tidak bisa dipercaya.

## 7. Perubahan di bagian lain

- **Panduan agen:**
  - bagian "Peranmu": pengelola iklan sekarang juga memantau dan boleh menjalankan perubahan kecil langsung lewat Difund;
  - aturan "Agen tidak pernah mengubah Meta" diganti dengan aturan di bagian 5;
  - bagian baru "Kampanye baru" dan "Memantau iklan" (termasuk 6.4);
  - urutan Pekerja menjadi: Memproses rapat, Mengerjakan tugas, Merge tugas web yang disetujui, Memantau iklan, Akhir sesi;
  - daftar endpoint baru;
  - jenis tugas `kampanye baru` ditambahkan ke daftar jenis.
- **Jenis tugas dan jenis aksi:** `kampanye baru` ditambahkan ke `JENIS_TUGAS`, `JENIS_AKSI`, `jenisMeta`, `jenisRincian`, validasi, kartu, siapkan, tayangkan, dan arsip.
- **Pengaturan program:** sakelar "Agen boleh mengubah iklan langsung" (kolom baru di tab `Program`, bawaan mati).
- **Pembuatan kampanye di Meta:** fungsi baru di `src/lib/meta/` untuk membuat kampanye PAUSED dengan anggaran kampanye dan strategi tawaran.

## 8. Pendekatan yang dipertimbangkan

1. **Agen memantau, Difund menjaga batas (dipilih pemilik).**
   - Agen menilai sekali sehari di sesi Pekerja dan memakai konteks, misalnya data piksel yang kacau.
   - Batas perubahan langsung diperiksa di kode Difund sebelum menulis ke Meta.
   - Biayanya: pemantauan hanya sekali sehari.
2. **Rumus tetap di Difund tanpa agen.**
   - Tiap jam, cepat dan bisa ditebak.
   - Bisa memakai job harian Difund yang sudah dijadwalkan di Coolify.
   - Buta konteks: data salah tetap dieksekusi.
3. **Automated Rules bawaan Meta.**
   - Dijalankan Meta tiap jam.
   - Logikanya terbatas, riwayat tidak terlihat di Difund, dan batas budget program sulit dijaga.

Untuk izin agen, pemilik memilih:
- **B (dipilih):** perubahan kecil langsung, perubahan besar minta izin;
- **A:** semua lewat persetujuan;
- **C:** agen bebas penuh.

## 9. Diserahkan ke pembuat

- Field Graph API yang tepat untuk membuat kampanye dengan anggaran kampanye. Pembuat juga memutuskan apakah perlu menyetel tanda Advantage+ secara eksplisit, asalkan hasilnya sesuai 4.2.
- Bentuk persis respons `…/pantau` dan cara mengambil insights per iklan secara efisien (satu panggilan per kampanye atau per akun).
- Tampilan "Perubahan oleh agen" dan kartu `kampanye baru`, mengikuti gaya kartu `iklan baru` yang ada.
- Pembagian ke task dan PR.
