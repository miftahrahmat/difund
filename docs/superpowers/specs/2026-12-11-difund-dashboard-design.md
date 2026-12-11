# Desain: Dashboard Difund

Tanggal: 11 Desember 2026
Status: disetujui pemilik (11 Desember 2026)

## 1. Maksud dan alasan

Pemilik dashboard memegang empat peran di lembaga donasi (Amal Sholeh):

1. **Advertiser Meta Ads.** Alur kerjanya: konsep, konten, copywriting, setting iklan, monitoring, laporan harian/mingguan di Google Sheets, dan laporan akhir. Bagian laporan paling menyita waktu, dan semuanya masih manual: angka disalin dari Ads Manager dan Metabase ke Sheets.
2. **Data support.** Divisi lain meminta data, sering langsung tanpa dicatat, sehingga ada permintaan yang terlupa atau tidak terkirim.
3. **Analis data.** Pemilik butuh partner berpikir untuk mengambil keputusan yang lebih tajam berdasarkan data.
4. **Inovasi.** Pemilik harus menghasilkan ide baru untuk memudahkan calon donatur berdonasi dan berinteraksi dengan aplikasi.

Tujuannya satu aplikasi web yang menghilangkan pekerjaan salin-tempel dan penyusunan laporan, mencatat semua permintaan data, dan menyediakan ruang kerja dengan Claude sebagai partner untuk konsep, copy, kreatif, analisis, dan ide.

## 2. Sasaran, bukan sasaran, anti-sasaran

**Sasaran**
- Data harian iklan (Meta) dan data website (Metabase) untuk kampanye aktif masuk ke Google Sheets setiap pagi tanpa disentuh, mengikuti format laporan yang sudah dipakai.
- Pemilik bisa menarik data secara manual kapan saja, untuk kampanye dan rentang tanggal tertentu.
- Laporan mingguan dan laporan akhir tersusun otomatis dari data harian.
- Alur iklan dari konsep sampai siap tayang dikerjakan Claude, dengan persetujuan pemilik di setiap tahap.
- Setiap divisi punya landing page sendiri untuk mengajukan permintaan data. Tidak ada lagi permintaan yang hilang.
- Partner analis dan bank ide memakai Claude lewat login claude.ai yang sudah dimiliki pemilik, tanpa biaya Claude API.

**Bukan sasaran (untuk versi ini)**
- Integrasi Claude API di dalam aplikasi.
- Platform iklan selain Meta (Google Ads, TikTok, dan lain-lain).
- Menggantikan Metabase sebagai alat BI. Dashboard memakai Metabase sebagai sumber, bukan saingannya.
- Akun login untuk setiap orang di divisi lain.

**Anti-sasaran (gagal walaupun secara teknis jalan)**
- Iklan tayang atau anggaran terpakai tanpa pemilik menekan "Publikasikan" sendiri.
- Data pribadi donatur (nama, nomor HP, email) tersalin ke Sheets, Claude, atau landing page. Dashboard hanya memakai angka agregat.
- Format laporan berubah sehingga atasan atau divisi lain harus belajar membaca laporan baru.
- Pemilik malah harus merawat aplikasi lebih lama daripada waktu yang dihemat.

## 3. Batasan dan fakta yang sudah diketahui

- Pemilik punya **akses penuh Meta Business Manager** untuk akun iklan yang dikelola.
- Data website (isi form, transaksi, donatur baru, raihan donasi) ada di **Metabase** milik lembaga. Pemilik akan menyiapkan question Metabase untuk dipakai per kampanye. Saat ini sudah ada question seperti "Total donasi & transaksi program per tanggal" (id 56) dan question donatur baru.
- Konektor yang sudah tersambung di Claude: Google Sheets, Google Drive, Google Docs, Metabase, Canva.
- Login claude.ai (langganan) **tidak boleh** dipakai sebagai mesin AI di dalam aplikasi. Yang dipakai adalah arah sebaliknya: Claude di claude.ai membaca dan menulis data lewat konektor.
- Kalau organisasi memakai paket Claude Team/Enterprise, konektor custom hanya bisa ditambahkan admin organisasi. Versi pertama tidak membutuhkan konektor custom (lihat bagian 6.6).

### Format laporan yang sudah ada (acuan wajib)

Contoh: spreadsheet "Dai Peduli Sudan". **Satu spreadsheet per program, satu tab per bulan** (nama tab "November 2026"). Baris 1 berisi judul kolom, baris 2 keterangan, baris 3 dan seterusnya satu baris per tanggal (1–31), lalu baris TOTAL. Kolom:

| Kolom | Judul | Sumber |
|---|---|---|
| A | Tanggal | — |
| B | Jangkauan | Meta (reach) |
| C | Tayangan | Meta (impressions) |
| D | Link diklik | Meta (link clicks) |
| E | Isi form | Metabase |
| F | Result | Meta (hasil/konversi kampanye) |
| G | Transaksi | Metabase |
| H | Donatur Baru | Metabase |
| I | Konversi (Tayang→Klik) | Rumus |
| J | Konversi (Klik→Form) | Rumus |
| K | Konversi (Form→Donasi) | Rumus |
| L | Cost per Klik | Rumus |
| M | Cost per Lead | Rumus |
| N | Cost per Donor | Rumus |
| O | Raihan Donasi (conversion value Meta) | Meta |
| P | Raihan Donasi (website) | Metabase |
| Q | Biaya Iklan (semua kampanye program ini, per tanggal) | Meta (spend) |

Catatan: angka Jangkauan di baris TOTAL **tidak boleh** berupa jumlah jangkauan harian, karena orang yang sama terhitung berkali-kali. Total jangkauan bulanan diambil langsung dari Meta untuk rentang satu bulan.

**Satu baris = satu program per tanggal, gabungan semua kampanye program itu** (sesuai keterangan kolom Q). *[Keputusan pembuat desain]* Kolom B–D, F, O, Q adalah gabungan semua kampanye yang dipetakan ke program di Pengaturan. Kampanye yang tidak ingin dihitung cukup tidak dipetakan. Karena jangkauan tidak bisa dijumlahkan antar-kampanye, jangkauan harian dan bulanan diambil dengan satu query Insights level akun yang difilter ke ID kampanye program itu, bukan dengan menjumlahkan kampanye.

Spreadsheet contoh berisi nilai (bukan rumus) dan kolom I–N berketerangan "Akan terisi otomatis". *[Keputusan pembuat desain]* Aplikasi hanya menulis kolom sumber (B–H, O–Q). Kolom I–N dan baris TOTAL diisi rumus dari template tab bulan, dan aplikasi tidak pernah menimpanya. Spreadsheet program yang sudah ada dipakai apa adanya (ditautkan di Pengaturan), tidak dibuat ulang.

## 4. Pendekatan yang dipertimbangkan

| Pendekatan | Ringkas | Kelebihan | Kekurangan |
|---|---|---|---|
| A. Sheets + Looker Studio | Semua di Sheets, tampilan di Looker Studio | Cepat, gratis, familiar | Otomatisasi Meta, alur persetujuan, dan landing page terbatas |
| **B. Aplikasi web khusus** ← dipilih | Aplikasi sendiri, menarik Meta dan Metabase, alur persetujuan, landing page | Paling otomatis, alur bisa persis sesuai kebutuhan | Paling lama dibangun, perlu hosting dan perawatan |
| C. Gabungan Sheets + dashboard ringan | Sheets sebagai gudang data, dashboard tipis di atasnya | Cepat jadi | Otomatisasi iklan end-to-end sulit |

**Dipilih: B**, oleh pemilik, karena ingin otomatisasi dari konsep sampai pelaporan.

Keputusan turunan yang diambil pemilik:

- **AI: konektor ke claude.ai (pilihan 1)**, bukan Claude API (biaya per pemakaian) dan bukan AI gratisan lain (risiko data donatur dipakai untuk pelatihan model). Konsekuensinya, pekerjaan AI terjadi saat pemilik meminta di claude.ai, bukan berjalan sendiri di aplikasi.
- **Database: Google Sheets + Drive**, bukan database sungguhan, Notion, atau artefak Claude. Alasannya: familiar, data mentah bisa dibuka dan dikoreksi, gratis, dan konektor Google sudah tersambung di Claude. Notion lemah untuk angka harian. Artefak tidak bisa berjalan terjadwal atau menyimpan token Meta.
- **Persetujuan sebelum tayang: wajib.** Aplikasi hanya membuat kampanye berstatus PAUSED. Tayang hanya lewat tombol yang ditekan pemilik.

## 5. Gambaran tampilan

```
┌ DIFUND ─────────────────────────────────────────────────────────┐
│ Hari ini: 3 permintaan data jatuh tempo · 2 draf menunggu       │
│ persetujuanmu · CPD "Sudan" naik 18% vs minggu lalu             │
├─────────────┬───────────────────────────────────────────────────┤
│ Iklan       │ Program ▸ Kampanye ▸ Draf ▸ Kreatif ▸ Siap tayang │
│             │ ▸ Tayang ▸ angka harian ▸ laporan                 │
│ Permintaan  │ Antrean: baru · dikerjakan · terkirim (+tenggat)  │
│ Analisis    │ Tren, funnel Tayang→Klik→Form→Donasi, catatan     │
│ Inovasi     │ Bank ide: masalah donatur → ide → uji → hasil     │
│ Pengaturan  │ Program ↔ kampanye Meta ↔ question Metabase       │
└─────────────┴───────────────────────────────────────────────────┘
```

Halaman depan adalah daftar "yang perlu kamu urus hari ini". Grafik ada di halaman masing-masing modul.

## 6. Bagian yang sudah diputuskan

### 6.1 Penarikan data (Meta + Metabase)

- **Terjadwal:** setiap pagi (usulan pukul 06.00 WIB) aplikasi menarik data **kemarin**, dan hanya untuk kampanye yang **sedang aktif**. "Aktif" berarti status kampanye di Meta ACTIVE, atau kampanye yang punya biaya iklan kemarin, supaya hari terakhir kampanye yang baru dihentikan tetap tercatat.
- **Manual:** tombol "Tarik data" dengan pilihan program/kampanye dan rentang tanggal, untuk mengisi data yang terlewat atau mengoreksi angka yang direvisi Meta (atribusi Meta bisa berubah beberapa hari setelahnya).
- **Meta:** lewat Meta Marketing API (Insights) per hari untuk kampanye program: reach, impressions, link clicks, results, conversion value, spend.
- **Arti "Result" (F) dan "Raihan Donasi Meta" (O)** *[keputusan pembuat desain]*: di Pengaturan, tiap program punya pilihan event konversi (misalnya purchase/donasi pixel atau custom conversion). Defaultnya event optimasi kampanye. Kolom F = jumlah event itu, kolom O = nilai event itu, dengan setelan atribusi default akun iklan. Saat pembangunan, angka hasil tarikan wajib dicocokkan dengan kolom Results di Ads Manager untuk satu kampanye nyata sebelum dianggap selesai.
- **Metabase:** pemilik adalah admin Metabase. Konektor Metabase di claude.ai sudah bisa menjangkau instance-nya, artinya Metabase bisa diakses dari internet. *[Keputusan pembuat desain]* Konektor itu hanya bisa dipakai Claude, tidak bisa dipakai aplikasi. Untuk penarikan otomatis tiap pagi, aplikasi memakai API key Metabase yang dibuat pemilik di menu Admin (sekali saja). Konektor Metabase tetap dipakai Claude untuk analisis di claude.ai. Fallback kalau pemilik tidak mau membuat API key: kolom Metabase diisi oleh scheduled task Claude lewat konektor. Cara ini kurang andal, jadi bukan pilihan utama. Aplikasi menjalankan question yang ditautkan ke kampanye/program dengan parameter tanggal. Disarankan satu question berparameter (program/kampanye + tanggal). Satu question per kampanye juga harus didukung.
- **Penulisan:** data ditulis ke baris tanggal yang sesuai di tab bulan yang sesuai di spreadsheet program. Kalau tab bulan belum ada, aplikasi membuatnya dari template. Penarikan ulang menimpa baris yang sama (idempoten), bukan menambah baris baru.
- **Koreksi manual vs tarikan ulang** *[keputusan pembuat desain]*: penarikan terjadwal hanya menulis baris *kemarin*, jadi koreksi manual di hari-hari sebelumnya aman. Penarikan manual menimpa kolom sumber pada rentang yang dipilih, dan sebelum menimpa aplikasi menampilkan peringatan berisi jumlah sel yang nilainya berbeda.
- **Pemetaan** program ↔ kampanye Meta ↔ question Metabase ↔ spreadsheet diatur di halaman Pengaturan dan disimpan di spreadsheet konfigurasi.
- Setiap penarikan dicatat (waktu, kampanye, berhasil/gagal, pesan error) dan kegagalan tampil di halaman depan.

### 6.2 Alur iklan: konsep sampai tayang

Status satu draf iklan, berurutan:

1. **Konsep diminta.** Pemilik meminta di claude.ai, misalnya "buat konsep dan 5 copy untuk kampanye X". Claude membaca data kampanye sebelumnya dari Sheets/Metabase.
2. **Draf konsep.** Claude menulis konsep, copy (teks utama, judul, deskripsi, CTA), dan usulan target ke tab **Draf**.
3. **Konsep disetujui** (atau dikembalikan dengan catatan) oleh pemilik di dashboard.
4. **Kreatif dibuat.** Claude membuat gambar dan video iklan, lalu menyimpan tautannya di baris draf.
5. **Kreatif disetujui** (atau dikembalikan dengan catatan) oleh pemilik di dashboard.
6. **Disiapkan di Meta.** Aplikasi membuat kampanye, ad set, dan iklan di Meta dengan status **PAUSED**, memakai copy dan kreatif yang disetujui. Tautan ke Ads Manager disimpan.
7. **Dipublikasikan.** Hanya pemilik yang bisa menekan tombol ini. Aplikasi mengubah status kampanye menjadi ACTIVE.

Setelah tayang, kampanye otomatis masuk ke daftar penarikan data (6.1).

**Isi setting kampanye** *[keputusan pembuat desain]*:
- **Default per program di Pengaturan** (jarang berubah): Facebook Page, akun Instagram, pixel dan event konversi, URL tujuan, tujuan kampanye (objective).
- **Diusulkan Claude di draf, dicek pemilik saat persetujuan**: anggaran (harian atau total, nominal), jadwal, target audiens (lokasi, umur, minat), dan penempatan (default: Advantage+ placements).
- Defaultnya satu draf membuat satu kampanye baru. Opsi "tambahkan ke kampanye yang sudah ada" membuat ad set dan iklan baru di dalam kampanye yang dipilih.
- Anggaran ditampilkan besar dan jelas di layar persetujuan dan di layar publikasi.

**Pembuatan kreatif:** Claude di claude.ai memakai konektor **Canva** (sudah tersambung) untuk membuat gambar dan video pendek. Kalau ada brand kit, Canva memakainya. File diekspor ke folder Drive per program/kampanye. Desain tetap bisa disunting manual di Canva.

### 6.3 Laporan

- **Harian:** spreadsheet program yang terisi otomatis (6.1). Itulah laporan harian.
- **Mingguan: laporan berbentuk desain visual**, dibuat dari data harian. Setiap Senin aplikasi menyusun ringkasan minggu sebelumnya per program (total, perbandingan dengan minggu sebelumnya, funnel, biaya per hasil, grafik harian), lalu merendernya menjadi satu halaman desain (PNG + PDF) yang disimpan di folder Drive program. Angkanya juga ditulis ke tab "Mingguan" di spreadsheet program. Narasi singkat bisa ditambahkan Claude saat diminta, lalu desain dirender ulang.
- **Akhir: laporan berbentuk desain PDF beberapa halaman.** Saat kampanye selesai, pemilik menekan "Buat laporan akhir". Aplikasi menyusun angka keseluruhan dan merendernya ke PDF berdesain di Drive. Narasi (ringkasan, pembelajaran, rekomendasi) ditulis Claude di claude.ai ke kolom narasi laporan, lalu PDF dirender ulang.
- **Mesin desain laporan** *[keputusan pembuat desain]*: template HTML/CSS di dalam aplikasi dengan identitas visual lembaga (logo, warna, font), dirender ke PDF/PNG dengan headless Chromium. Autofill brand template Canva tidak dipilih karena butuh paket Canva Enterprise dan tidak bisa berjalan otomatis tanpa Claude. Kalau pemilik punya contoh desain laporan yang sudah dipakai, template meniru contoh itu. *[Keputusan pembuat desain]* Karena data website (Metabase) tercatat per program, laporan akhir dibuat per program untuk periode yang dipilih (biasanya periode kampanye). Angka Meta juga dirinci per kampanye.
- Satu minggu = Senin–Minggu. Minggu yang melintasi dua bulan dihitung utuh (data dibaca dari dua tab bulan).
- Raihan donasi versi Meta dan versi website ditampilkan berdampingan beserta selisihnya, sebagai cek akurasi pelacakan.

### 6.4 Permintaan data

- **Landing page khusus per divisi** (misalnya `/minta/keuangan`, `/minta/program`) tanpa login. Divisi sudah terisi otomatis, judul halaman menyebut nama divisi.
- Isian formulir: nama peminta, data yang diminta, untuk keperluan apa, format yang diinginkan, tenggat.
- Setelah dikirim, peminta mendapat tautan unik untuk melihat status permintaannya: baru → dikerjakan → terkirim.
- Pemilik bisa mencatat permintaan lisan/chat sendiri dalam beberapa detik dari dashboard.
- Antrean di dashboard menandai permintaan yang mendekati tenggat atau lewat tenggat. Halaman depan menampilkan jumlahnya.
- Saat ditandai "terkirim", pemilik menempel tautan file atau hasil (misalnya tautan Drive atau question Metabase), dan tautan itu tampil di halaman status peminta.
- Daftar divisi diatur di Pengaturan.

### 6.5 Analisis dan inovasi

- **Analisis:** halaman berisi tren per program dan funnel Tayang → Klik → Form → Donasi. Tanya-jawab mendalam dilakukan di claude.ai: Claude membaca Sheets dan Metabase, lalu menulis temuan dan rekomendasi ke tab **Catatan Analisis**, yang ditampilkan di dashboard.
- **Inovasi:** tab **Bank Ide** dengan alur masalah donatur → ide → rencana uji → hasil → keputusan. Ide bisa ditambah pemilik di dashboard atau oleh Claude dari claude.ai. Titik macet funnel (misalnya klik tinggi tetapi form rendah) ditampilkan sebagai pemicu ide.

### 6.6 Cara Claude terhubung

Versi pertama tidak memakai konektor custom. Claude di claude.ai membaca dan menulis lewat konektor **Google Sheets, Drive, Metabase, dan Canva** yang sudah ada. Supaya Claude menulis dengan format yang benar, repo menyertakan **panduan untuk Claude** (instruksi Project di claude.ai): nama tab, kolom, nilai status yang sah, dan aturan "jangan ubah tab data harian". Konektor custom (MCP) baru dibangun kalau penulisan lewat Sheets terbukti rawan salah format.

### 6.7 Penyimpanan

- **Spreadsheet konfigurasi** (satu): Program, Kampanye, Divisi, Log penarikan.
- **Spreadsheet kerja** (satu): Draf iklan, Permintaan, Catatan Analisis, Bank Ide.
- **Spreadsheet per program** (sesuai format yang sudah ada): tab per bulan dan tab Mingguan.
- **Drive:** folder per program berisi kreatif dan laporan akhir.
- Tab dan kolom inti diproteksi supaya hanya pemilik (akun yang juga dipakai aplikasi) yang bisa mengubah strukturnya.

### 6.8 Teknologi (keputusan pembuat desain, bukan pemilik)

- Next.js (Node.js) di **VPS milik pemilik**, dijalankan dengan Docker Compose dan reverse proxy (misalnya Caddy) untuk HTTPS. Penarikan terjadwal dan laporan mingguan memakai penjadwal di dalam container (atau cron sistem yang memanggil endpoint internal), dengan zona waktu Asia/Jakarta. Chromium untuk render PDF/PNG ikut di image Docker, jadi VPS sebaiknya punya RAM minimal 2 GB.
- Google Sheets/Drive API **atas nama akun Google pemilik** (OAuth dengan akses offline, refresh token disimpan terenkripsi), bukan service account. Alasannya: service account tidak punya ruang Drive sendiri, dan kebijakan berbagi Google Workspace sering memblokir berbagi file ke akun luar. Dengan cara ini file baru (tab bulan, Docs laporan, folder) dimiliki pemilik.
- Meta: system user token dari Business Manager dengan izin `ads_read` dan `ads_management`.
- Metabase: API key.
- Login dashboard admin: Google login yang dibatasi ke akun pemilik. Landing page permintaan bersifat publik, tetapi tautan status memakai token acak.
- Semua token/kunci disimpan sebagai environment variable / file `.env` di VPS (tidak di-commit), tidak pernah di Sheets atau repo.
- Kegagalan job terjadwal dicatat di Log penarikan dan tampil di halaman depan, supaya tidak gagal diam-diam.

### 6.9 Urutan pembangunan (usulan pembuat desain)

1. Fondasi: proyek, login, Pengaturan (pemetaan program/kampanye/question).
2. Penarikan data Meta + Metabase ke spreadsheet program (terjadwal + manual). Ini penghemat waktu terbesar.
3. Landing page permintaan data + antrean.
4. Laporan mingguan dan laporan akhir.
5. Alur draf → kreatif → siapkan di Meta (PAUSED) → publikasi, plus panduan untuk Claude.
6. Halaman analisis dan bank ide.

## 7. Diserahkan ke pembangun

- Struktur kode, pustaka UI, dan desain visual (bersih, mudah dibaca di laptop dan HP).
- Penanganan batas kuota API (Sheets, Meta, Metabase) dan percobaan ulang.
- Detail rumus konversi dan biaya per hasil, mengikuti arti kolom di spreadsheet contoh. Pembagian dengan nol ditampilkan sebagai kosong, bukan error.
- Bentuk persis tab Draf, Permintaan, Catatan Analisis, dan Bank Ide, selama memenuhi alur di atas.
- Notifikasi tambahan di luar dashboard (misalnya email ringkasan harian ke pemilik) bersifat opsional.
