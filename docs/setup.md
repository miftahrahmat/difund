# Panduan Penyiapan Difund di VPS

Panduan ini untuk pemilik yang bukan pengembang. Ikuti urutannya. Siapkan dulu: sebuah VPS (Linux) dengan Docker dan Docker Compose, sebuah nama domain yang bisa diarahkan ke VPS, serta akses ke Google, Meta Business Manager, dan Metabase.

> **Memakai Coolify?** Ikuti [coolify.md](coolify.md) untuk langkah 0 dan 7 (domain, deploy, tarikan pagi); langkah lainnya tetap dari panduan ini.

## 0. Domain dan VPS

1. Buat DNS record tipe **A** untuk domain Anda (misalnya `difund.contoh.org`) ke alamat IP VPS.
2. Pastikan port **80** dan **443** terbuka di firewall VPS (dipakai Caddy untuk HTTPS otomatis).
3. Ambil kode: `git clone <alamat-repo-ini> difund && cd difund`.

## 1. Membuat OAuth Client Google

1. Buka <https://console.cloud.google.com>, buat proyek baru (atau pakai yang ada).
2. **APIs & Services → Library**: aktifkan **Google Sheets API**.
3. **APIs & Services → OAuth consent screen** (di konsol baru: **Google Auth Platform → Audience**). Isi nama aplikasi dan email, lalu pilih jenis pengguna:
   - **Akun Google Workspace** (email kantor dengan domain lembaga): pilih **Internal**. Selesai, tidak perlu verifikasi.
   - **Akun Gmail biasa**: pilih **External**, lalu tekan **Publish app** sampai statusnya **In production**. Tidak perlu mengirim aplikasi untuk verifikasi Google; saat login nanti muncul peringatan *"Google hasn't verified this app"*. Itu wajar untuk aplikasi pribadi: klik **Advanced → Go to ... (unsafe)** lalu lanjutkan.
   - **Penting:** jangan biarkan status **Testing**. Pada status Testing, Google mencabut izin login setiap **7 hari**. Akibatnya tarikan otomatis pukul 06:00 gagal dan dashboard meminta *login ulang* (pesan `invalid_grant`). Kalau ini terjadi, ubah status seperti di atas, lalu keluar dan login lagi di dashboard.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**, tipe **Web application**.
5. Pada **Authorized redirect URIs** isi: `https://{domain}/api/auth/callback/google` (ganti `{domain}` dengan domain Anda).
6. Simpan. Salin **Client ID** ke `AUTH_GOOGLE_ID` dan **Client secret** ke `AUTH_GOOGLE_SECRET` (langkah 5).

Akun Google yang dipakai login harus punya akses edit ke spreadsheet konfigurasi dan semua spreadsheet program. Hanya email di `OWNER_EMAIL` yang boleh masuk.

## 2. Spreadsheet konfigurasi

1. Buat spreadsheet Google **kosong** (nama bebas, misalnya "Difund Konfigurasi").
2. Salin ID-nya dari alamat: `https://docs.google.com/spreadsheets/d/`**`INI_ID_NYA`**`/edit`. Isikan ke `CONFIG_SPREADSHEET_ID`.
3. Aplikasi membuat sendiri tab **Program**, **Kampanye**, dan **Log** saat pertama dibuka. Jangan mengganti nama tab atau judul kolomnya.

## 3. Spreadsheet program

Setiap program punya spreadsheet laporan sendiri. Syaratnya:

- Sudah berisi **minimal satu tab bulan** dalam format yang ada, misalnya `November 2026`. Aplikasi menyalin tab bulan terbaru untuk membuat bulan berikutnya.
- Tata letak tab: baris 1 judul kolom, baris 2 keterangan, baris tanggal mulai baris 3 (tanggal 1 di baris 3, tanggal `d` di baris `d + 2`), dan tulisan **TOTAL** di kolom A pada baris `jumlah hari + 3` (November 30 hari, jadi TOTAL di baris 33).
- Judul kolom di baris 1 dicek sebelum menulis (huruf besar/kecil diabaikan, cukup memuat kata ini): B "Jangkauan", C "Tayangan", D "Klik", E "Isi form", F "Result", G "Transaksi", H "Donatur", O dan P "Raihan", Q "Biaya". Kalau ada kolom yang disisipkan atau digeser, aplikasi menolak menulis dan menyebut kolomnya, misalnya `Tab "November 2026" tidak sesuai format: judul kolom G harus memuat "transaksi" (sekarang "...")`.
- Aplikasi hanya menulis kolom B sampai H dan O sampai Q di baris tanggal, serta sel B di baris TOTAL. Kolom I sampai N tidak disentuh.
- Kalau tab tidak sesuai format, aplikasi **menolak menulis** dan menampilkan pesan seperti: `Tab "November 2026" tidak sesuai format: baris TOTAL tidak ditemukan di baris 33`. Perbaiki tab itu, lalu tarik ulang.
- Tab sementara bernama `<Bulan> <Tahun> (menyiapkan)` (misalnya `Desember 2026 (menyiapkan)`) berarti pembuatan tab bulan baru gagal di tengah jalan. Aman dihapus; aplikasi akan membuatnya lagi.
- Kolom I sampai N di baris tanggal, serta kolom C sampai Q di baris TOTAL, **harus berupa rumus** (lihat langkah wajib di bawah). Kalau masih berisi angka tetap, aplikasi menolak memakai tab itu dan menampilkan pesan seperti: `Tab "November 2026" masih berisi angka tetap di sel N12. Ubah kolom I–N dan baris TOTAL menjadi rumus (...)`.
- **Pemeriksaan pertama:** setelah tab bulan baru dibuat otomatis untuk pertama kali, buka tab itu dan periksa bahwa rumus di baris TOTAL mencakup **semua baris tanggal** (misalnya `=SUM(B3:B33)` untuk bulan 31 hari). Ini hanya bisa dipastikan di Google Sheets sungguhan. Kalau ada yang salah, kabari pengembang.

### Ubah tab bulan terakhir menjadi rumus (wajib, sekali saja)

Kalau spreadsheet program **belum punya tab bulan sama sekali**, aplikasi membuat tab bulan pertama sendiri dari template bawaan (judul kolom, keterangan, baris tanggal, rumus I–N, dan baris TOTAL), jadi spreadsheet kosong pun bisa langsung dipakai. Setelah itu, aplikasi membuat tab bulan baru dengan **menyalin tab bulan terakhir**, lalu mengosongkan kolom sumber (B–H dan O–Q). Kolom I–N dan baris TOTAL tidak disentuh. Kalau kolom itu masih berisi **angka yang diketik**, tab baru akan membawa angka bulan lalu. Karena itu aplikasi menolak tab seperti itu, dan Anda perlu mengubahnya menjadi rumus **sekali** pada tab bulan terbaru di setiap spreadsheet program. Bulan-bulan berikutnya ikut tersalin otomatis.

Misalkan bulan itu punya `n` hari (November: `n = 30`). Baris tanggal adalah baris 3 sampai `n + 2`, dan baris TOTAL adalah baris `t = n + 3` (November: baris 33).

1. **Kolom I–N di baris tanggal.** Ketik rumus berikut di baris 3, lalu salin ke bawah sampai baris tanggal terakhir (pilih I3:N3, salin, pilih I4:N{n+2}, tempel). Google Sheets menyesuaikan nomor barisnya sendiri.

   | Kolom | Arti | Rumus di baris 3 |
   |---|---|---|
   | I | Konversi Tayang→Klik | `=IFERROR(D3/C3,"")` |
   | J | Konversi Klik→Form | `=IFERROR(E3/D3,"")` |
   | K | Konversi Form→Donasi (Transaksi / Isi form) | `=IFERROR(G3/E3,"")` |
   | L | Cost per Klik | `=IFERROR(Q3/D3,"")` |
   | M | Cost per Lead | `=IFERROR(Q3/E3,"")` |
   | N | Cost per Donor (Biaya / Donatur Baru) | `=IFERROR(Q3/H3,"")` |

   **Kolom N: pastikan pembaginya sesuai kebiasaan laporanmu** (Donatur Baru di kolom H, atau Transaksi di kolom G; kalau Transaksi, pakai `=IFERROR(Q3/G3,"")`). Rumus lain boleh disesuaikan, asalkan tetap berupa rumus.

2. **Baris TOTAL (baris `t`).**
   - Kolom **C–H** dan **O–Q**: jumlah baris tanggal, misalnya untuk November (`n = 30`): `=SUM(C3:C32)` di C33, `=SUM(D3:D32)` di D33, dan seterusnya sampai H33, lalu `=SUM(O3:O32)`, `=SUM(P3:P32)`, `=SUM(Q3:Q32)`. Umumnya: `=SUM(X3:X{n+2})` untuk kolom X.
   - Kolom **I–N**: rumus rasio yang sama, tetapi merujuk baris TOTAL, misalnya `=IFERROR(D33/C33,"")` di I33, `=IFERROR(Q33/H33,"")` di N33.
   - Kolom **B** (jangkauan bulanan) dibiarkan: **diisi aplikasi**. Jangkauan tidak boleh dijumlahkan per hari.
3. Sel yang kosong di kolom-kolom itu diperbolehkan; yang ditolak hanya angka atau teks yang diketik langsung.
4. Jalankan **Tarik data** lagi. Kalau masih ada sel yang terlewat, pesan error menyebut nama sel berikutnya.

## 4. Meta (Facebook/Instagram Ads)

1. Buka <https://developers.facebook.com>, **My Apps → Create App**, pilih tipe **Business**.
2. Di **Business Manager** (business.facebook.com) → **Business Settings → Users → System Users**, buat **System User** dengan peran **Admin**.
3. **Add Assets**: assign akun iklan yang dipakai program, dengan akses ke akun iklan tersebut.
4. Pilih System User itu → **Generate New Token**. Pilih aplikasi tadi, set kedaluwarsa **Never** (tanpa kedaluwarsa), centang izin **`ads_management`, `ads_read`, `business_management`, `pages_show_list`, `pages_read_engagement`, `pages_manage_ads`**, dan `instagram_basic` bila ada. Izin Page baru muncul di dialog bila System User sudah diberi peran di aplikasi (Assign assets → Apps → aplikasi ini → Full control). `ads_read` dipakai untuk membaca data kampanye dan Insights; sisanya untuk memasang iklan (langkah 5, lihat `docs/langkah-5-pemilik.md`). Beri System User juga akses ke **Page** dan **akun Instagram** program (Add Assets), bukan hanya akun iklan.
5. Salin token ke `META_ACCESS_TOKEN`. Jangan membagikannya.

### Tipe aksi hasil (`meta_result_action_type`)

Kolom "Result" laporan dihitung dari jumlah aksi bertipe tertentu. Nilai yang umum:

- `offsite_conversion.fb_pixel_purchase` (pembelian/donasi via Pixel)
- `offsite_conversion.fb_pixel_lead` (lead/isi formulir via Pixel)
- `offsite_conversion.custom.<id>` (konversi kustom, `<id>` angka milik konversi itu)

Cara mencari yang benar: di Ads Manager, buka kolom **Results** dan lihat definisinya (klik kepala kolom → *Results* menyebut peristiwa yang dihitung), atau buka **Events Manager** → pilih Pixel/dataset → peristiwa yang dioptimasi oleh kampanye. Peristiwa kustom diberi ID di Events Manager → *Custom Conversions*.

## 5. Metabase

1. Di Metabase: **Admin → Authentication → API Keys → Create API Key**. Pilih grup yang boleh membaca data donasi. Salin key ke `METABASE_API_KEY`, dan alamat Metabase ke `METABASE_URL`.
2. Buat **question** SQL (native) per program, sesuai kontrak ini:
   - Variabel: `tanggal_mulai` dan `tanggal_selesai` bertipe **Date**, `program` bertipe **Text** (opsional). Kalau question memakai `{{program}}`, Difund mengisinya dengan **ID program**, atau dengan isian "Slug program di Metabase" bila diisi. Karena itu, samakan ID program dengan slug program di website.
   - Hasil memuat **tepat** kolom: `tanggal`, `isi_form`, `transaksi`, `donatur_baru`, `raihan_donasi`, satu baris per tanggal.
   - **Hanya angka agregat. Jangan ada data pribadi donatur** (nama, email, telepon).
3. Kolom `tanggal` harus berformat `YYYY-MM-DD` (boleh diikuti jam, misalnya `2026-12-01T00:00:00+07:00`). Format lain seperti `01/12/2026` ditolak dengan pesan `kolom 'tanggal' harus berformat YYYY-MM-DD`.
4. **Tanggal harus dihitung dalam WIB (Asia/Jakarta)**, sama seperti laporan dan akun iklan. Kalau basis data menyimpan waktu dalam UTC, donasi pukul 00:00–06:59 WIB akan masuk ke tanggal sebelumnya bila tidak dikonversi. Contoh kerangka untuk PostgreSQL dengan kolom `timestamptz` (sesuaikan nama tabel dan kolom dengan basis data Anda):

```sql
SELECT
  DATE(d.created_at AT TIME ZONE 'Asia/Jakarta')  AS tanggal,
  COUNT(*)                                         AS isi_form,
  COUNT(*) FILTER (WHERE d.status = 'paid')        AS transaksi,
  COUNT(DISTINCT d.donor_id) FILTER (
    WHERE d.status = 'paid' AND d.is_first_donation
  )                                                AS donatur_baru,
  COALESCE(SUM(d.amount) FILTER (WHERE d.status = 'paid'), 0) AS raihan_donasi
FROM donasi d
WHERE DATE(d.created_at AT TIME ZONE 'Asia/Jakarta') BETWEEN {{tanggal_mulai}} AND {{tanggal_selesai}}
  [[AND program = {{program}}]]
GROUP BY DATE(d.created_at AT TIME ZONE 'Asia/Jakarta')
ORDER BY tanggal;
```

   Cara konversi berbeda per jenis basis data: kolom `timestamp` tanpa zona yang berisi waktu UTC di PostgreSQL memakai `(d.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta'`; MySQL memakai `DATE(CONVERT_TZ(d.created_at, '+00:00', '+07:00'))`. Kalau basis data sudah menyimpan waktu WIB, cukup `DATE(d.created_at)`.

5. Simpan question, lalu catat angka ID-nya dari alamat (`/question/56-...` berarti ID 56). Satu program boleh punya beberapa question; hasilnya dijumlahkan per tanggal.

## 6. Mengisi `.env`

1. `cp .env.example .env`
2. Buat dua rahasia: `openssl rand -hex 32` untuk `TOKEN_ENC_KEY`, dan sekali lagi untuk `CRON_SECRET`. Buat satu lagi (`openssl rand -base64 32`) untuk `AUTH_SECRET`.
3. Isi semua baris: `OWNER_EMAIL` (email Google Anda), `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `CONFIG_SPREADSHEET_ID`, `META_ACCESS_TOKEN`, `METABASE_URL`, `METABASE_API_KEY`, dan `DIFUND_DOMAIN` (domain saja, tanpa `https://`; Compose mengubahnya menjadi `AUTH_URL=https://<domain>` untuk Auth.js).
4. Biarkan `TOKEN_STORE_PATH=/data/google-token.enc` dan `META_API_VERSION` apa adanya.
5. `CRON_SECRET` hanya boleh berisi huruf, angka, dan `. _ ~ + = -` (hasil `openssl rand -hex 32` sudah aman).
6. Berkas `.env` rahasia. Jangan di-commit atau dibagikan.

## 7. Menjalankan

```bash
docker compose --env-file .env -f deploy/docker-compose.yml up -d --build
```

Ini menjalankan tiga layanan: `app` (dashboard), `cron` (tarikan otomatis setiap hari pukul 06:00 WIB), dan `caddy` (HTTPS otomatis). Alamat job harian (`/api/jobs/...`) sengaja tidak dibuka ke internet; hanya `cron` yang memanggilnya lewat jaringan internal Docker. Pertama kali butuh beberapa menit. Periksa dengan `docker compose --env-file .env -f deploy/docker-compose.yml ps`.

1. Buka `https://{domain}`, login dengan akun Google pemilik, dan setujui akses Google Sheets.
2. Buka **Pengaturan**, tambahkan program: ID program, nama, tautan spreadsheet program, ID akun iklan Meta, tipe aksi hasil, ID question Metabase, dan (opsional) parameter program. Isi juga daftar kampanye Meta untuk program itu.
3. Buka **Tarik data**, pilih program dan tanggal **kemarin**, jalankan. Periksa hasilnya di tab bulan spreadsheet program.

## 8. Pencocokan wajib

Sebelum mengandalkan laporan otomatis, bandingkan hasil tarikan dengan Ads Manager pada tanggal yang sama. Satu baris laporan adalah **gabungan semua kampanye yang dipetakan ke program itu**, jadi di Ads Manager pilih (centang) **semua** kampanye tersebut dan lihat baris totalnya, atau uji dengan program yang dipetakan ke **tepat satu** kampanye. Set rentang tanggal Ads Manager ke satu hari itu saja.

- **Jangkauan** (Reach)
- **Klik** (klik tautan / Link clicks)
- **Result** (sesuai tipe aksi hasil yang dipilih)
- **Biaya** (Amount spent)

Angkanya harus sama. Kalau berbeda, periksa:

- tipe aksi hasil (`meta_result_action_type`) di Pengaturan;
- daftar kampanye program di Pengaturan (apakah sama dengan yang dicentang di Ads Manager);
- zona waktu akun iklan (lihat di bawah);
- **setelan atribusi**: aplikasi memakai setelan atribusi default akun iklan. Kalau kolom Ads Manager memakai jendela atribusi lain (misalnya *Compare attribution settings* atau jendela 1 hari klik), angka Result dan Raihan Donasi Meta bisa berbeda.

**Meta merevisi angka beberapa hari ke belakang** (konversi yang terlambat tercatat, penyesuaian penagihan). Tarikan otomatis hanya menulis baris kemarin, jadi revisi itu tidak ikut masuk. Disarankan seminggu sekali menjalankan **Tarik data** manual untuk **7 hari terakhir** (pratinjau dulu untuk melihat berapa sel yang berubah). Ingat bahwa tarikan manual menimpa kolom sumber (B–H, O–Q) pada rentang itu, termasuk koreksi yang diketik tangan.

Ulangi pencocokan **keesokan paginya** untuk baris yang diisi **tarikan otomatis 06:00** (bukan tarikan manual), supaya jalur otomatis juga terbukti benar. Kolom Isi form, Transaksi, Donatur Baru, dan Raihan Donasi (website) dicocokkan dengan Metabase untuk tanggal yang sama dalam WIB.

**Zona waktu akun iklan.** Laporan memakai tanggal WIB. Meta menghitung "satu hari" menurut zona waktu akun iklan (Ads Manager → Pengaturan akun iklan). Kalau zona waktunya bukan Asia/Jakarta, tarikan tetap berjalan, tetapi pesannya diberi akhiran `(Perhatian: zona waktu akun iklan ..., bukan Asia/Jakarta)` dan muncul di **Perlu perhatian** di Beranda. Angka per tanggal dari Meta dan dari Metabase lalu bisa bergeser beberapa jam, jadi bandingkan dengan hati-hati.

## 9. Pemecahan masalah

- **"Akun Google belum tersambung"** atau **"Izin Google kedaluwarsa atau dicabut (invalid_grant)"**: sesi Google belum tersimpan, sudah dicabut, atau kedaluwarsa. Keluar dari dashboard lalu login lagi dengan akun pemilik. Kalau terulang kira-kira tiap 7 hari, aplikasi OAuth masih berstatus *Testing*: ikuti langkah 1.3.
- **"API key Metabase ditolak"**: key salah, dihapus, atau grupnya tidak boleh membaca question. Buat key baru di Metabase, isi `METABASE_API_KEY`, lalu `docker compose --env-file .env -f deploy/docker-compose.yml up -d`.
- **Kesalahan Meta, kode 190** (token tidak valid/kedaluwarsa): buat token System User baru (langkah 4), isi `META_ACCESS_TOKEN`, jalankan ulang compose seperti di atas.
- **Tab "... tidak sesuai format"** atau **"... masih berisi angka tetap di sel ..."**: lihat bagian 3.
- **"Tarikan otomatis hari ini belum tercatat"** (Beranda, setelah 06:30 WIB): layanan `cron` tidak memanggil aplikasi atau panggilannya gagal sebelum sempat mencatat Log. Lihat `docker compose --env-file .env -f deploy/docker-compose.yml logs cron`, pastikan ketiga layanan berjalan (`... ps`), lalu jalankan tarikan kemarin lewat **Tarik data**.
- **Di mana melihat kegagalan**: halaman **Beranda**, bagian **Perlu perhatian**, dan tab **Log** di spreadsheet konfigurasi (waktu, jenis, program, rentang tanggal, status, pesan).
- Log layanan: `docker compose --env-file .env -f deploy/docker-compose.yml logs -f app` (ganti `app` dengan `cron` atau `caddy`).

## 10. Memperbarui aplikasi

```bash
git pull && docker compose --env-file .env -f deploy/docker-compose.yml up -d --build
```

Data token Google tersimpan di volume `difund-data` dan tidak hilang saat pembaruan.
