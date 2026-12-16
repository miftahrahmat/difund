# Memasang Difund di Coolify

Panduan ini pengganti langkah **0** dan **7** di [setup.md](setup.md) bila VPS memakai **Coolify**. Langkah lain di setup.md (OAuth Google, spreadsheet, Meta, Metabase, pencocokan) tetap sama. Contoh di sini memakai domain `indit.amalsholeh.com`.

Di Coolify yang dipasang hanya **app**. Layanan `caddy` dan `cron` dari `deploy/docker-compose.yml` tidak dipakai:

- domain dan HTTPS ditangani proxy bawaan Coolify;
- tarikan pagi dijalankan oleh **Scheduled Task** Coolify.

## 1. DNS

Buat DNS record tipe **A** untuk `indit.amalsholeh.com` ke IP server Coolify.

## 2. Resource aplikasi

Difund adalah aplikasi server Next.js (ada login, API, dan penyimpanan token), **bukan situs statis**. Jangan pakai *Static/SPA*, *nginx*, atau *Publish directory* `/dist`.

1. Buat resource dari repo GitHub `miftahrahmat/difund`, branch `main`. Kalau resource yang sudah ada tidak bisa diganti jenis build-nya, buat resource baru.
2. **Build strategy / Build pack**: **Dockerfile**.
   - **Base directory**: `/`
   - **Dockerfile location**: `/deploy/Dockerfile`
3. **Ports exposed**: `3000`.
4. **Domain**: `https://indit.amalsholeh.com`. Harus `https://` dan tanpa `:80`, karena login Google menolak alamat `http://`.
5. Kosongkan *Install/Build/Start command*. Semuanya sudah diatur di Dockerfile.

## 3. Penyimpanan permanen (wajib)

Token login Google disimpan terenkripsi di `/data`. Tanpa penyimpanan permanen, token itu hilang setiap kali deploy dan Anda harus login ulang.

Di menu **Storages / Persistent storage**, tambahkan **Volume** (bukan *bind mount* ke folder host):

- **Name**: `difund-data`
- **Destination path**: `/data`

Aplikasi berjalan sebagai user non-root. Volume Docker mewarisi izin folder `/data` dari image. Sebaliknya, folder host (bind mount) biasanya milik root sehingga aplikasi tidak bisa menulis token di sana.

## 4. Environment Variables

Isi di menu **Environment Variables**. Cara membuat rahasia ada di setup.md langkah 6.

| Nama | Nilai |
|---|---|
| `AUTH_URL` | `https://indit.amalsholeh.com` |
| `AUTH_TRUST_HOST` | `true` |
| `OWNER_EMAIL` | email Google pemilik |
| `AUTH_SECRET` | hasil `openssl rand -base64 32` |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | dari OAuth client Google |
| `TOKEN_ENC_KEY` | hasil `openssl rand -hex 32` |
| `TOKEN_STORE_PATH` | `/data/google-token.enc` |
| `CONFIG_SPREADSHEET_ID` | ID spreadsheet konfigurasi |
| `META_ACCESS_TOKEN` | token System User Meta |
| `META_API_VERSION` | `v23.0` |
| `METABASE_URL`, `METABASE_API_KEY` | alamat dan API key Metabase |
| `CRON_SECRET` | hasil `openssl rand -hex 32` |
| `AGENT_TOKEN` | hasil `openssl rand -hex 32`; kosongkan untuk mematikan API agen |
| `PIXABAY_API_KEY` | API key gratis dari pixabay.com/api/docs (setelah masuk) untuk pencarian foto stok desainer; kosongkan untuk mematikannya |
| `ANALISIS_TRIGGER_ID` | bagian `trig_…` dari alamat pemicu API tugas "Analisis sesuai permintaan" (lihat agen-setup.md); kosongkan untuk mematikan tombol Analisis sekarang |
| `ANALISIS_TRIGGER_TOKEN` | kunci pemicu itu, hanya tampil sekali di claude.ai; isi hanya di sini; kosongkan untuk mematikan tombol Analisis sekarang |
| `KERJA_TRIGGER_ID` | bagian `trig_…` dari alamat pemicu API tugas "Kerjakan keputusan Difund" (lihat agen-setup.md); kosongkan untuk mematikan tombol Kerjakan sekarang |
| `KERJA_TRIGGER_TOKEN` | kunci pemicu itu, hanya tampil sekali di claude.ai; isi hanya di sini; kosongkan untuk mematikan tombol Kerjakan sekarang |

- `DIFUND_DOMAIN` tidak perlu diisi, karena hanya dipakai versi Compose.
- Untuk variabel rahasia, **matikan** pilihan *Build variable / Available at build time*. Aplikasi tidak membutuhkannya saat build, dan rahasia jadi tidak tersimpan di lapisan image.

Di Google Cloud, **Authorized redirect URI** OAuth client harus `https://indit.amalsholeh.com/api/auth/callback/google`.

## 5. Health check (disarankan)

Aktifkan health check:

- **Host**: `127.0.0.1` (jangan `localhost`: di dalam container `localhost` mengarah ke IPv6 `::1`, sedangkan Next.js hanya mendengar IPv4, sehingga health check gagal dengan "Connection refused")
- **Path**: `/login`
- **Port**: `3000`
- **Status**: `200`

## 6. Tarikan otomatis pagi (Scheduled Task)

Di menu **Scheduled Tasks** resource ini, tambahkan task baru:

- **Name**: `tarik-harian`
- **Command**: `node /app/jobs/harian.mjs`
- **Container**: container app ini (biarkan default)
- **Frequency**: jadwal untuk pukul **06:00 WIB**:
  - `0 23 * * *` bila zona waktu server Coolify **UTC** (bawaan);
  - `0 6 * * *` bila zona waktu server sudah diatur ke `Asia/Jakarta`.

  Zona waktu server terlihat di menu **Servers → (server Anda) → Configuration**.

Cara kerja skrip `/app/jobs/harian.mjs`:

- Memanggil job harian lewat `127.0.0.1` dari dalam container. Rahasianya dibaca dari `CRON_SECRET` dan tidak tampil di perintah maupun log.
- Mengulang hingga 3 kali hanya bila aplikasi belum siap menerima koneksi.
- Keluar dengan status gagal bila job gagal, sehingga kegagalan terlihat di riwayat Scheduled Task.

Uji sekali dengan tombol eksekusi manual di Scheduled Task, lalu periksa tab **Log** di spreadsheet konfigurasi.

## 7. Deploy dan pemeriksaan pertama

1. Tekan **Deploy**. Build pertama butuh beberapa menit.
2. Buka `https://indit.amalsholeh.com`, login dengan akun pemilik, lalu lanjutkan setup.md langkah 7 butir 1–3 dan langkah 8.

## Perbedaan dengan versi Compose

- Di versi Compose, Caddy memblokir `/api/jobs/*` dari internet. Di Coolify alamat itu terbuka, tetapi tetap hanya bisa dipakai dengan `CRON_SECRET` (64 karakter acak). Jaga kerahasiaannya.
- Pemecahan masalah di setup.md langkah 9 tetap berlaku. Perintah `docker compose ... logs` diganti dengan menu **Logs** di Coolify (log aplikasi) dan riwayat **Scheduled Tasks** (log tarikan pagi).
- Pembaruan aplikasi: merge ke `main`, lalu **Redeploy** (atau aktifkan auto-deploy). Token tetap aman di volume `difund-data`.
