# Ruang Kerja Agen Difund: dari analisis iklan sampai tayang

Status: draf, menunggu persetujuan pemilik.
Melanjutkan: `docs/superpowers/specs/2026-12-11-difund-dashboard-design.md` (spesifikasi awal). Aturan di sana tetap berlaku kecuali disebut lain di sini.

**Yang digantikan dokumen ini. [keputusan pembuat desain]** Dari spesifikasi awal, bagian berikut digantikan oleh rancangan di sini:
- Alur iklan di 6.2: tab Draf di spreadsheet kerja dan Claude menulis lewat konektor Sheets. Diganti tugas, konten, dan API agen.
- Tab "Catatan Analisis" di 6.5. Diganti tab Laporan.
- Aturan 6.6 "tanpa konektor custom, menulis lewat Sheets". Untuk alur iklan, diganti API agen.

Membuat kampanye baru dari nol tetap rencana nanti dan akan memakai model tugas yang sama. Landing page permintaan data dan laporan mingguan tidak terpengaruh.

Penanda **[keputusan pembuat desain]** berarti bagian itu usulan saya, bukan keputusan pemilik. Pemilik bisa mengubahnya saat membaca.

## 1. Maksud dan alasannya

Sekarang halaman **Data iklan** hanya menampilkan angka harian per program. Pemilik ingin Difund menjadi tempat kerja iklan yang utuh:

1. **Claude menganalisis** data iklan. Bahannya bukan cuma angka: juga konten iklan, audiens, waktu tayang, dan riwayat perubahan.
2. Hasil analisis **dibahas di rapat** dengan pemilik.
3. **Claude mengerjakan hasil rapat.** Contoh: "tambah konten gambar" → Claude membuat brief → membuat kontennya → pemilik menyetujui → iklan tayang.
4. Seluruh proses itu **terlihat sebagai timeline** yang bisa dipantau pemilik. Bentuknya ruang kerja visual: gedung tiga lantai dengan karakter agen Claude (analis, copywriter, desainer, video editor, pengelola iklan, strategi) dan pemilik sendiri.

Alasannya: pemilik memegang iklan, data, dan analisis sendirian. Pekerjaan yang paling memakan waktu adalah membaca data, menulis brief, dan membuat materi iklan. Pekerjaan itu yang diambil alih Claude. Keputusan dan persetujuan tetap di tangan pemilik.

## 2. Tujuan, bukan tujuan, dan yang harus dihindari

### Tujuan

- Semua bahan analisis iklan per program tersedia di satu tempat. Pemilik membacanya di halaman Data iklan, Claude membacanya lewat API.
- Claude bisa menyusun laporan analisis yang siap dibahas di rapat.
- Keputusan rapat menjadi daftar tugas dengan pemilik tugas (peran agen) dan status yang jelas.
- Tugas pembuatan konten gambar berjalan sampai ada hasil yang bisa disetujui atau diminta revisi di Difund.
- Setelah disetujui pemilik, Difund sendiri memasang iklan di Meta dan menayangkannya.
- Pemilik bisa melihat dalam sekali pandang siapa sedang mengerjakan apa dan apa yang menunggu dirinya, lewat Gedung Difund.

### Bukan tujuan (versi ini)

- Produksi video jadi. Video editor versi pertama hanya membuat brief dan storyboard (lihat 6.5).
- Membuat kampanye Meta baru dari nol. Versi pertama memasang iklan di ad set yang sudah ada, menjeda iklan, dan mengubah anggaran kampanye atau ad set (lihat 6.6).
- Mengukur donasi per iklan dari Metabase. Donasi di Metabase hanya agregat per program. Per iklan hanya tersedia "result" dari pixel Meta. Atribusi per iklan butuh UTM di tautan, dan itu proyek terpisah.
- Akses tim atau banyak pengguna. Difund tetap hanya untuk pemilik.
- Obrolan dengan Claude di dalam Difund, atau Claude API di dalam aplikasi.

### Harus dihindari

- **Iklan tayang, berubah anggaran, atau dijeda tanpa pemilik menekan tombol persetujuan di Difund.** Kunci apa pun yang dipegang Claude tidak boleh bisa memicu perubahan di Meta.
- Data pribadi donatur masuk ke bahan analisis, laporan, prompt, atau konten.
- Konten yang mengarang fakta program, angka, atau kisah penerima manfaat. Gambar buatan AI tidak boleh ditampilkan seolah foto penerima manfaat asli (lihat 6.4).
- Tab data harian dan format laporan yang sudah ada berubah.
- Biaya perawatan dan pemakaian lebih besar dari waktu yang dihemat.

## 3. Batasan

- **Pendekatan B (dipilih pemilik).** Claude bekerja di sesi Claude, baik terjadwal maupun dipanggil pemilik. Claude membaca dan menulis Difund lewat endpoint. Difund menjadi papan kerja, tempat persetujuan, dan pelaksana ke Meta. Tidak ada kunci Claude API di Difund.
- **Token Meta sudah punya izin `ads_management`** (kata pemilik), jadi Difund bisa membuat dan mengubah iklan.
- **Konektor yang tersedia untuk sesi Claude:** Canva (desain, generate gambar, ekspor), Metabase, Google Sheets/Drive, Claude Meetings.
- Penyimpanan tetap mengikuti spesifikasi awal: Google Sheets sebagai data, ditambah volume `/data` di server yang sudah dipakai untuk token.
- **OAuth Google aplikasi saat ini hanya punya scope `spreadsheets`.** Rancangan ini sengaja tidak butuh scope Drive (lihat 6.4).
- Stack yang ada: Next.js 15 App Router, React 19, TypeScript strict, Tailwind v4, Vitest. Deploy lewat Coolify oleh pemilik, satu container, dengan volume `/data`.
- Semua teks antarmuka berbahasa Indonesia. Zona waktu bisnis Asia/Jakarta.
- Rahasia hanya di environment variable. Tidak pernah di-commit, ditulis ke Sheets, atau dicetak di log.

## 4. Pendekatan yang dipertimbangkan

| | A. Claude API di dalam Difund | B. Sesi Claude memakai Difund (dipilih) |
|---|---|---|
| Cara kerja | Difund memanggil Claude API untuk analisis, brief, dan copy | Sesi Claude terjadwal atau dipanggil membaca bahan dan menulis hasil lewat API Difund |
| Biaya | Tagihan API terpisah per pemakaian | Memakai langganan Claude yang sudah ada |
| Akses ke Canva, Meetings, Metabase | Harus dibangun ulang di Difund | Sudah tersedia lewat konektor |
| Kecepatan reaksi | Langsung | Mengikuti jadwal sesi, atau saat pemilik memanggil |

Pemilik memilih **B**.

## 5. Gambaran alur

```
 Data Meta + Metabase
        │  (Difund menarik dan merangkum)
        ▼
 [1] Bahan analisis ──► halaman Data iklan (dibaca pemilik)
        │               API agen (dibaca Claude)
        ▼
 [2] Laporan analisis (ditulis Claude: temuan + usulan)
        │
        ▼
 Rapat pemilik + Claude ──► keputusan
        │
        ▼
 [3] Tugas per peran: brief → copy/konten → paket iklan
        │   status terlihat di timeline dan di Gedung Difund
        ▼
 [4] Menunggu persetujuan pemilik ──► revisi (kembali ke agen)
        │ setujui
        ▼
 [5] Difund memasang di Meta (PAUSED) → pemilik "Setujui & tayangkan" → ACTIVE
```

Lima bagian ini dibangun berurutan (lihat 8). Setiap bagian sudah berguna sebelum bagian berikutnya ada.

## 6. Bagian yang sudah diputuskan

### 6.1 Bahan analisis (halaman Data iklan + API)

Halaman Data iklan yang sekarang tetap ada: KPI, grafik harian, tabel harian. Di bawahnya ditambah bagian berikut, dengan program dan rentang tanggal sama seperti filter yang ada.

**a. Konten iklan.** Satu kartu atau baris per iklan aktif dalam rentang:
- Gambar mini, teks utama, judul, dan CTA dari kreatif iklan.
- Nama kampanye dan ad set.
- Spend, jangkauan, tayangan, frekuensi, klik tautan, CTR, CPC, result (sesuai `metaResultActionType` program), biaya per result.
- Untuk video: hook rate (putar 3 detik ÷ tayangan) dan hold rate (ThruPlay ÷ putar 3 detik).
- Peringkat kualitas, interaksi, dan konversi dari Meta.
- Bisa diurutkan per metrik.

**b. Kelelahan kreatif.** Untuk iklan dengan spend terbesar: tren harian frekuensi, CTR, dan biaya per result. Iklan ditandai "mulai lelah" kalau frekuensi naik sementara CTR turun. **[keputusan pembuat desain]** Ambang awal: frekuensi 7 hari > 3 dan CTR 7 hari terakhir turun ≥ 20% dibanding 7 hari sebelumnya. Ambang disimpan sebagai konstanta yang mudah diubah.

**c. Audiens.** Rincian spend, result, dan biaya per result menurut:
- usia × jenis kelamin;
- platform dan penempatan;
- provinsi.

**d. Waktu.** Result dan biaya per result per jam (zona waktu akun iklan) dan per hari dalam seminggu.

**e. Riwayat perubahan.** Aktivitas akun iklan dari Meta dalam rentang: anggaran diubah, iklan dijeda, iklan baru. Tujuannya supaya analisis bisa mengaitkan naik-turun angka dengan perubahan.

**f. Ringkasan donasi program.** Angka Metabase per program yang sudah ada: isi form, transaksi, donatur baru, raihan. Disertai catatan bahwa angka ini tidak bisa dipecah per iklan.

Sumber data: Meta Marketing API insights di level `ad`, ditambah breakdown, data kreatif iklan, dan activities akun. Semua hanya membaca. Data diambil saat halaman dibuka.

**Yang sama dipakai API.** `GET /api/agen/bahan?program=<id>&dari=<tgl>&sampai=<tgl>` mengembalikan isi a–f sebagai JSON, dihitung oleh kode yang sama dengan halaman. Claude tidak butuh token Meta sendiri.

Tanpa data pribadi: semua isinya agregat dari Meta dan Metabase. Tidak ada nama, nomor, atau email donatur.

### 6.2 API agen dan cara Claude bekerja

**Siapa "agen".** Agen adalah sesi Claude dengan **peran**: Analis, Strategi, Copywriter, Desainer, Video editor, Pengelola iklan. **[keputusan pembuat desain]** Peran adalah label pada tugas, bukan program terpisah. Satu sesi boleh mengerjakan beberapa peran berturut-turut. Gedung Difund menampilkan tiap peran sebagai karakter sendiri.

**Di mana Claude berjalan. [keputusan pembuat desain]**
- Sesi Claude Code di cloud (claude.ai/code) dengan **tugas terjadwal**. Repo `miftahrahmat/difund` terpasang **hanya untuk dibaca**, supaya sesi bisa membaca panduan agen.
  - Panduan penyiapan meminta pemilik memasang repo tanpa izin push. Ditambah proteksi cabang `main` (wajib lewat PR yang digabung pemilik).
  - Alasannya: kalau sesi bisa push ke `main` dan Coolify men-deploy otomatis, kode yang menjaga gerbang persetujuan bisa ikut berubah.
- Environment sesi mengizinkan host `indit.amalsholeh.com`. Token agen disimpan sebagai rahasia jaringan environment, jadi tidak pernah muncul di percakapan.
- Jadwal awal "pekerja": **3× sehari pada 08.00, 13.00, dan 19.00 WIB**. Tiap kali jalan, sesi mengambil tugas berstatus `antre` atau `revisi` dan mengerjakannya. Ditambah "analisis mingguan" setiap Senin 07.00 WIB.
- Pemilik juga bisa memanggil Claude kapan saja di sesi biasa ("kerjakan tugas yang antre").
- Difund tidak bisa membangunkan sesi Claude. Karena itu kecepatan reaksi mengikuti jadwal. Hal ini ditampilkan di Difund ("dikerjakan pada putaran berikutnya, ±13.00").

**API agen.**
- Endpoint JSON di bawah `/api/agen/*`, dikecualikan dari login Google di middleware.
- Diamankan dengan `Authorization: Bearer <AGENT_TOKEN>`. `AGENT_TOKEN` adalah env baru, berbeda dari `CRON_SECRET`, dan dibandingkan dengan `timingSafeEqual`.
- Endpoint minimal:

| Endpoint | Fungsi |
|---|---|
| `GET /api/agen/program` | Daftar program aktif (id, nama, default iklan) |
| `GET /api/agen/bahan` | Bahan analisis (6.1) |
| `POST /api/agen/laporan` | Kirim laporan analisis |
| `POST /api/agen/keputusan` | Usulkan keputusan dari rapat (status `usulan`, 6.3) |
| `GET /api/agen/keputusan?rapat=<id>` | Cek apakah rapat sudah diproses |
| `GET /api/agen/tugas?status=...` | Ambil tugas |
| `POST /api/agen/tugas` | Buat sub-tugas di bawah tugas yang ada |
| `PATCH /api/agen/tugas/:id` | Ubah status (hanya status milik agen) dan isi hasil |
| `POST /api/agen/tugas/:id/konten` | Unggah gambar dan teks iklan untuk tugas |

**Batas kewenangan token agen (inti keamanan).** Token agen hanya bisa:
- mengusulkan keputusan (status `usulan`);
- membuat sub-tugas di bawah tugas yang sudah ada;
- mengubah status ke `dikerjakan` atau `menunggu persetujuan`;
- menulis hasil, catatan, dan konten.

Token agen **tidak bisa**:
- mengonfirmasi keputusan atau membuat tugas tingkat atas;
- mengubah status ke `disetujui`, `revisi`, atau `dibatalkan`;
- memicu apa pun ke Meta.

Status persetujuan hanya bisa diubah lewat aksi di halaman Difund oleh sesi login pemilik. Status Meta (`disiapkan di Meta`, `tayang`) hanya diubah Difund sendiri setelah aksi pemilik.

**Panduan agen.** Repo menyertakan `docs/panduan-agen.md`, instruksi untuk sesi Claude. Isinya:
- arti tiap peran dan urutan kerja;
- cara memanggil API dan nilai status yang sah;
- format laporan analisis dan format brief;
- aturan konten (6.4);
- larangan: data pribadi donatur, fakta karangan, menyentuh Meta langsung, mengubah tab data harian.

Prompt tugas terjadwal cukup berbunyi "ikuti `docs/panduan-agen.md`, peran: pekerja".

### 6.3 Laporan analisis, rapat, dan tugas

**Laporan analisis** (ditulis Analis lewat API, dibaca di Difund):
- program, periode, waktu dibuat;
- ringkasan 3–5 kalimat;
- temuan, masing-masing dengan angka pendukung dari bahan;
- usulan tindakan bernomor, misalnya "tambah 3 konten gambar untuk usia 35–54", "jeda iklan X, sudah lelah", "geser anggaran ke Instagram Reels";
- status: `draf` → `siap dibahas` → `sudah dibahas`.

Halaman laporan bisa dicetak dan dibagikan sebagai bahan rapat.

**Rapat (diputuskan pemilik).**
- Bentuknya rapat tim sungguhan (Meet/Zoom) yang **direkam oleh Claude Meetings**.
- Claude membaca ringkasan, keputusan, dan action item rapat lewat konektor Meetings, lalu **mengusulkan keputusan** ke Difund.
- Pemilik **mengonfirmasi** dulu di Difund sebelum tugas mulai dikerjakan.

Alurnya:
1. Pemilik mengirim Claude Meetings ke rapat iklan. **[keputusan pembuat desain]** Judul rapat memuat kata "iklan", supaya pekerja bisa mengenalinya.
2. Pada putaran berikutnya, sesi pekerja mencari rapat yang dihadiri Claude sejak putaran sebelumnya dan judulnya memuat "iklan". ID rapat disimpan di tab Keputusan, supaya satu rapat tidak diproses dua kali.
3. Untuk tiap keputusan rapat, pekerja memanggil `POST /api/agen/keputusan`. Isinya:
   - program;
   - laporan terkait (kalau ada);
   - teks keputusan;
   - kutipan pendek dari ringkasan rapat;
   - rencana tugas: jenis, peran, judul.
   Keputusan masuk dengan status `usulan`.
4. Di Difund, pemilik melihat daftar usulan per rapat. Setiap usulan bisa disunting, lalu **Konfirmasi** atau **Tolak**.
5. Konfirmasi membuat status keputusan `dikonfirmasi` dan membuat tugasnya berstatus `antre`. Laporan terkait otomatis menjadi `sudah dibahas`.
6. Pemilik juga bisa menambah keputusan sendiri lewat form, misalnya untuk rapat yang tidak direkam. Keputusan dari form langsung `dikonfirmasi`.

**Batas kewenangan.** Agen tidak bisa membuat tugas tingkat atas sendiri. Tugas tingkat atas hanya lahir dari keputusan yang sudah dikonfirmasi. Agen hanya boleh membuat **sub-tugas** di bawah tugas yang sudah ada, misalnya memecah "tambah konten gambar" menjadi brief, copy, dan gambar. Akibatnya, transkrip yang salah dibaca tidak bisa memicu rangkaian kerja tanpa sepengetahuan pemilik.

**Tugas.**
- Kolom inti:
  - id, keputusan/rapat asal, program, jenis, peran, judul, isi (brief atau instruksi);
  - tugas induk, status, hasil (teks), konten terlampir, target Meta;
  - waktu dibuat dan diubah.
- Jenis tugas versi pertama: `brief`, `copy`, `konten gambar`, `storyboard video`, `iklan baru`, `jeda iklan`, `ubah anggaran`.
- Tugas besar dipecah oleh agen menjadi sub-tugas. Contoh "tambah konten gambar" menjadi brief (Strategi) → copy (Copywriter) + gambar (Desainer) → iklan baru (Pengelola iklan).

**Status tugas:**

```
antre → dikerjakan → menunggu persetujuan ─► disetujui ─► (selesai, atau untuk jenis Meta:)
             ▲                │                            disiapkan di Meta → tayang
             └──── revisi ◄───┘ (pemilik menulis catatan)
Kapan saja oleh pemilik: dibatalkan.     Kegagalan Meta: gagal (dengan pesan, bisa dicoba ulang).
```

Tidak semua tugas butuh persetujuan.
- **[keputusan pembuat desain]** `brief` dan `storyboard video` perlu persetujuan, karena brief yang salah membuang kerja berikutnya.
- `copy` dan `konten gambar` disetujui bersama sebagai satu **paket konten**.
- Jenis Meta selalu perlu persetujuan (6.6).

**Riwayat.** Setiap perubahan status dicatat dengan waktu, status asal dan tujuan, pelaku (peran agen atau "kamu"), dan catatan. Dari riwayat inilah timeline digambar.

**Penyimpanan. [keputusan pembuat desain]**
- Tab baru di spreadsheet konfigurasi: `Laporan`, `Keputusan` (status `usulan`, `dikonfirmasi`, `ditolak`; menyimpan ID rapat), `Tugas`, `Riwayat`. Pertimbangannya: tidak perlu env tambahan, dan pemilik bisa melihat datanya langsung di Sheets.
- Teks panjang (isi laporan, brief) disimpan di sel sebagai Markdown.
- Kalau ternyata melewati batas sel (50.000 karakter), dipindah ke file di `/data`.

### 6.4 Konten gambar

- **Desainer** memakai konektor Canva: desain dari template atau brand kit organisasi, lalu ekspor PNG. Ukuran awal: **1080×1080 (feed) dan 1080×1920 (story/reels)**. **[keputusan pembuat desain]**
- **Copywriter** menulis teks utama, judul, deskripsi, dan CTA untuk tiap konten. Fakta program hanya diambil dari informasi program yang tersedia (6.7), tidak dikarang.
- **Aturan foto.** Gambar orang, kegiatan, atau penerima manfaat **harus foto asli** milik organisasi. Gambar buatan AI hanya boleh untuk ilustrasi, latar, atau elemen grafis, dan tidak pernah tampil seolah dokumentasi nyata. Alasannya kejujuran kepada donatur dan kepercayaan publik.
- **Sumber foto asli. [keputusan pemilik, 11 Desember 2026]** Folder Google Drive per program, disebut **"Link konten"** (menggantikan `folder_foto`).
  - Tautan folder diisi di kolom `folder_konten_id` pada tab Program (lewat Pengaturan).
  - Difund membaca folder itu dengan scope Drive (`drive.readonly`) dan ikut mengirim daftar foto di `GET /api/agen/program/<id>` sebagai tautan bertanda berlaku 1 jam. Desainer mengunggahnya ke Canva dengan `upload-asset-from-url`.
  - Kartu konten mencatat nama file foto asli yang dipakai, supaya pemilik bisa memeriksanya.
  - Program tanpa Link konten, atau folder tanpa foto yang cocok: desainer hanya membuat desain tipografi/ilustrasi, dan menulis catatan di hasil tugas.
- **Logo. [keputusan pemilik, 11 Desember 2026]** Logo mitra opsional (kolom `logo_file_id`). Bila ada, desain memasang logo Amal Sholeh dan logo mitra berdampingan ("amalsholeh × mitra"); bila tidak ada, hanya logo Amal Sholeh. Logo tidak pernah dibuat atau digambar ulang.
- **Penyimpanan gambar. [keputusan pemilik, 11 Desember 2026]** Sesi Claude mengunggah hasil ekspor Canva ke `POST /api/agen/tugas/:id/konten`. Difund menyimpannya di Google Drive pemilik (scope `drive.file`) beserta tautan desain Canva, bukan di volume `/data`. Batas file 8 MB, hanya PNG dan JPEG, ukuran persis 1080×1080 atau 1080×1920. Gambar dan foto dikirim ke agen sebagai tautan bertanda (berlaku 1 jam), karena Canva hanya bisa mengambil dari URL publik.
- **Kartu persetujuan.** Pemilik melihat pratinjau gambar, teks iklan, brief asalnya, dan versi sebelumnya kalau ada revisi. Tombolnya **Setujui** dan **Minta revisi** (catatan wajib diisi). Revisi menghasilkan versi baru; versi lama tetap bisa dilihat.

### 6.5 Video editor (versi pertama)

Video editor menghasilkan **brief dan storyboard**: adegan, durasi, teks layar, musik, dan rujukan footage asli. Bentuknya teks, plus papan adegan dari Canva kalau memungkinkan. Video jadi dikerjakan pemilik atau tim, atau dibangun belakangan. Di Gedung Difund, karakter video editor tetap ada dan bekerja pada tugas storyboard.

### 6.6 Memasang dan menayangkan di Meta

Dikerjakan **oleh Difund**, bukan oleh Claude. Ada dua titik persetujuan pemilik. **[keputusan pembuat desain]** Ini menggabungkan keinginan pemilik ("setelah aku setujui, kamu publish") dengan aturan spesifikasi awal (dibuat PAUSED dulu, aktif hanya oleh pemilik):

1. **Setujui paket konten** (6.4). Setelah itu Pengelola iklan menyiapkan tugas `iklan baru`:
   - ad set tujuan (dari kampanye program di tab Kampanye);
   - nama iklan;
   - tautan tujuan (default program) dan CTA;
   - konten terpakai.
2. Tugas `iklan baru` masuk `menunggu persetujuan`. Pemilik membuka kartunya dan menekan **"Siapkan di Meta"**. Difund lalu:
   1. mengunggah gambar ke akun iklan;
   2. membuat creative dengan Page dan Instagram program;
   3. membuat iklan berstatus **PAUSED**.
   Kartu kemudian menampilkan pratinjau iklan dari Meta.
3. Pemilik menekan **"Tayangkan"**. Difund mengubah iklan menjadi **ACTIVE**, dan status menjadi `tayang`.

Kedua tombol di langkah 2 dan 3 boleh ditampilkan berdampingan sebagai satu alur di satu kartu. Yang penting: tidak ada yang ACTIVE tanpa klik pemilik.

**Jeda iklan** dan **ubah anggaran**: kartu menampilkan iklan, ad set, atau kampanye yang dimaksud dan alasannya (dari laporan).

**[keputusan pembuat desain]** Anggaran diubah di tempat anggaran itu berada:
- di kampanye kalau kampanye memakai anggaran kampanye (Advantage campaign budget);
- di ad set kalau tidak.

Difund memeriksanya dari Meta saat kartu dibuka. Agen cukup menyebut kampanye atau ad set. Untuk anggaran, kartu juga menampilkan **anggaran harian sekarang → usulan, dan selisih per hari dalam rupiah**. Satu tombol "Setujui & jalankan".

Keputusan rinci langkah 5 **[keputusan pembuat rencana, 12 Desember 2026]**:

- Status tugas tetap enam. Tugas `iklan baru` menjadi `disetujui` saat iklan ditayangkan; "Disiapkan", "Tayang", dan "Gagal" adalah status **aksi** di kartu (tab `AksiMeta`), bukan status tugas baru.
- Gambar: bila versi konten punya 1080×1080 dan 1080×1920, dibuat satu creative dengan *placement asset customization* (`asset_feed_spec`, label feed dan story); bila hanya satu ukuran, creative biasa (`object_story_spec.link_data`).
- Teks iklan diambil dari versi konten yang disetujui (`teksUtama`, `judul`, `deskripsi`), tidak bisa diubah agen.
- URL tujuan: default `url_tujuan` program, atau `https://www.amalsholeh.com/<slug>` bila kosong. Agen hanya boleh memakai URL `https:` di `amalsholeh.com`, `www.amalsholeh.com`, atau host `url_tujuan` program. CTA: `DONATE_NOW` (default), `LEARN_MORE`, `SIGN_UP`.
- Revisi atau batal setelah iklan PAUSED dibuat: Difund mengarsipkan iklan itu dulu; bila gagal, tidak ada yang berubah dan galat ditampilkan.
- Setiap ID kampanye, ad set, atau iklan di aksi harus ada di kampanye program, diperiksa saat aksi dikirim dan lagi saat dieksekusi.
- Aksi disimpan satu per tugas dengan status `rencana`, `diproses`, `disiapkan`, `selesai`, `gagal`, `diarsipkan`. `diproses` adalah kunci yang basi setelah 120 detik.

Kegagalan Meta (token, izin, ditolak review) membuat status `gagal` dengan pesan yang bisa dibaca. Kegagalan dicatat di Log dan tampil di beranda. Tombol "Coba lagi" tersedia.

**Default iklan per program. [keputusan pembuat desain]** Tab Program ditambah kolom `meta_page_id`, `meta_ig_user_id`, `url_tujuan`. Kolom ini bisa diisi di halaman Pengaturan (kolom N–P setelah `folder_konten_id`). Program tanpa default tidak bisa memasang iklan; kartu menampilkan alasannya.

### 6.7 Informasi program untuk agen

Supaya copy dan brief tidak mengarang, fakta program diambil dari halaman program di `amalsholeh.com/<slug>` (judul, tagline, dana tersedia, mitra, cerita), bukan dari kolom `catatan_agen`. **[keputusan pemilik, 11 Desember 2026]** Difund membaca halaman itu dan mengirimnya di `GET /api/agen/program/<id>` (bagian `halaman`). Agen hanya boleh memakai fakta dari bagian itu; bila kosong, agen menulis catatan dan tidak mengarang. Detail program juga memuat budget iklan, logo, dan foto (6.4).

### 6.8 Gedung Difund (visual timeline)

Halaman baru **Ruang kerja**. Isinya potongan gedung tiga lantai bergaya 3D dengan karakter 2D, seperti canvas yang sudah dilihat pemilik ("Gedung Difund: ruang kerja agen").

Acuan visualnya ada di repo:
- `docs/superpowers/specs/aset/gedung-difund-3d.png`: tangkapan layar.
- `docs/superpowers/specs/aset/gedung-difund-3d.html`: markup CSS 3D lengkap dengan ukuran ruang, perspektif, dan karakter SVG. Ini mockup statis, bukan kode jadi. Setiap ruang punya arti tetap:

| Lantai | Ruang | Isinya |
|---|---|---|
| 3 | Balkon / area nongkrong | Agen yang sedang tidak punya tugas |
| 2 | Area kerja | Analis, Copywriter, Desainer, Video editor di meja masing-masing saat punya tugas `dikerjakan`. Gelembung bicara berisi judul tugas. |
| 2 | Ruang rapat | Papan tugas berisi timeline: kolom **Analisis, Rapat, Brief, Produksi, Setuju, Tayang** dengan kartu tugas. Strategi ada di sini saat ada laporan `siap dibahas` atau tugas brief. |
| 1 | Ruang tamu, "meja kamu" | Karakter pemilik. Semua yang `menunggu persetujuan`, ditambah keputusan `usulan` yang menunggu konfirmasi, menumpuk di meja ini dengan jumlahnya, plus tombol "Lihat & setujui". |
| 1 | Garasi | Pengelola iklan dengan iklan berstatus `disiapkan di Meta` ("siap tayang") dan yang baru `tayang`. |

Di sisi kanan gedung ada label ringkas per lantai, misalnya "2 agen bekerja · 3 tugas", "4 menunggu kamu".

**Pemetaan kolom papan tugas:**

| Kolom | Isinya |
|---|---|
| Analisis | laporan `draf` |
| Rapat | laporan `siap dibahas` dan keputusan `usulan` |
| Brief | tugas brief yang belum disetujui |
| Produksi | copy, gambar, atau storyboard `antre`, `dikerjakan`, atau `revisi` |
| Setuju | semua yang `menunggu persetujuan` |
| Tayang | `disiapkan di Meta` dan `tayang` 7 hari terakhir |

**Perilaku:**
- Posisi karakter diturunkan dari status tugas. Halaman memeriksa data baru setiap 30 detik.
- Kalau status berubah, karakter berpindah ruang dengan animasi singkat (berjalan, atau naik dan turun lantai).
- Mengklik karakter, kartu di papan, atau tumpukan di meja membuka detail tugas: isi, hasil, riwayat, dan tombol persetujuan.
- **Timeline** di bawah gedung (atau sebagai tab) adalah daftar kronologis dari tab Riwayat per keputusan rapat, dengan langkah-langkah yang sudah dan belum lewat. Tampilan ini juga dipakai di HP dan untuk pembaca layar, karena gedung 3D tidak wajib di layar kecil.
- **[keputusan pembuat desain]** Teknik: CSS 3D (perspective dan preserve-3d) seperti di canvas, karakter sebagai komponen SVG. Tanpa mesin 3D atau game engine. Sudut pandang tetap; memutar dan zoom tidak masuk versi pertama.

## 7. Env dan konfigurasi baru

- `AGENT_TOKEN`: token acak minimal 32 byte untuk API agen.
- Tab baru di spreadsheet konfigurasi: `Laporan`, `Keputusan`, `Tugas`, `Riwayat`. Dibuat otomatis kalau belum ada, seperti tab yang sudah ada.
- `DIFUND_URL`: alamat publik Difund (`https://indit.amalsholeh.com`), dipakai membuat tautan bertanda untuk Canva. **[keputusan pemilik, 11 Desember 2026]**
- Kolom baru di tab Program: `meta_page_id`, `meta_ig_user_id`, `url_tujuan`. **[keputusan pemilik, 11 Desember 2026]** Kolom I–M: `nama_mitra`, `logo_file_id`, `budget_iklan`, `tanggal_mulai_iklan`, `folder_konten_id` (menggantikan `catatan_agen` dan `folder_foto`).
- Tab baru `Konten` untuk versi konten gambar. **[keputusan pemilik, 11 Desember 2026]**
- Tab baru `AksiMeta` untuk aksi Meta, satu baris per tugas. Header: `id, tugas_id, program_id, jenis, rincian_json, meta_json, status, pesan, dibuat, diubah`. **[keputusan pembuat rencana, 12 Desember 2026]**
- Token Meta (`META_ACCESS_TOKEN`) butuh izin `ads_management`, `ads_read`, `pages_read_engagement`, `pages_show_list`, `business_management`, dan akses ke Page serta akun Instagram program. **[keputusan pembuat rencana, 12 Desember 2026]**
- Scope Google Drive: `drive.readonly` (membaca Link konten dan logo) dan `drive.file` (menyimpan hasil). Google Drive API harus diaktifkan di proyek OAuth, dan pemilik masuk ulang untuk memberi izin. **[keputusan pemilik, 11 Desember 2026]**
- Pengaturan di claude.ai, dilakukan pemilik dengan panduan:
  - environment sesi cloud dengan host `indit.amalsholeh.com` dan rahasia `AGENT_TOKEN` untuk host itu;
  - tugas terjadwal pekerja dan analisis mingguan.

## 8. Urutan pembangunan [keputusan pembuat desain]

Tiap langkah punya rencana sendiri dan sudah berguna sendiri:

1. **Bahan analisis.** Bagian a–f di halaman Data iklan, ditambah `GET /api/agen/bahan` dan `GET /api/agen/program`. Hanya membaca dari Meta.
2. **Laporan analisis.** API agen (token, laporan), halaman laporan, `docs/panduan-agen.md` versi awal, dan tugas terjadwal analisis mingguan.
3. **Tugas dan timeline.** Tab Keputusan, Tugas, dan Riwayat; usulan keputusan dari Claude Meetings dan konfirmasi pemilik; API tugas; kartu persetujuan; timeline; Gedung Difund.
4. **Konten gambar.** Unggah konten, paket konten, revisi berversi, aturan konten di panduan.
5. **Pasang di Meta** (rencana: `docs/langkah-5-pemilik.md`). Default iklan program, siapkan PAUSED, pratinjau, tayangkan, jeda, dan ubah anggaran.

## 9. Pertanyaan yang sudah dijawab

Diperiksa oleh pembaca-pembangun pada 11 Desember 2026:
- **Bentuk rapat**: rapat tim + Claude Meetings, dengan konfirmasi pemilik di Difund (6.3). Dijawab pemilik.
- **Foto asli**: folder Drive per program (6.4). Dijawab pemilik.
- **Anggaran kampanye vs ad set**: keduanya didukung (6.6).
- **Acuan visual gedung**: ada di `docs/superpowers/specs/aset/` (6.8).
- **Repo di sesi pekerja**: hanya baca, ditambah proteksi `main` (6.2).
- **Hubungan dengan spesifikasi awal**: lihat "Yang digantikan dokumen ini" di atas.

## 10. Diserahkan ke pembangun

- Struktur kode, nama modul, dan pembagian komponen.
- Bentuk persis JSON API dan kolom tab baru, selama memenuhi isi di atas.
- Cache dan batas kuota Meta API (insights level iklan dengan breakdown cukup berat), termasuk percobaan ulang.
- Gaya visual karakter dan gedung, mengikuti canvas yang sudah ada dan gaya admin Difund.
- Teks persis di antarmuka, selama berbahasa Indonesia dan jelas.
- Kerangka uji. Logika status dan batas kewenangan token **wajib** punya tes.
