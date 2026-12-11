# Difund

Dashboard untuk lembaga nirlaba yang mengisi laporan harian Meta Ads di Google Sheets secara otomatis. Berjalan di VPS milik sendiri dengan Docker Compose.

## Fitur tahap 1

- Login Google khusus pemilik (`OWNER_EMAIL`).
- Pengaturan program, akun iklan Meta, kampanye, dan question Metabase (disimpan di spreadsheet konfigurasi).
- Penarikan data harian dari Meta Ads (hanya baca) dan Metabase (agregat tanpa data pribadi) ke kolom sumber di tab bulan.
- Tab bulan baru dibuat otomatis dari tab bulan sebelumnya. Kolom I–N dan baris TOTAL di tab bulan wajib berupa rumus (lihat panduan bagian 3).
- Tarikan otomatis tiap hari pukul 06:00 WIB, dan tarikan manual lewat halaman "Tarik data".
- Beranda berisi tarikan terakhir dan daftar "Perlu perhatian"; log tersimpan di tab Log.

## Dokumen

- [Panduan penyiapan di VPS](docs/setup.md)
- [Memasang di Coolify](docs/coolify.md)
- [Penyiapan agen analis mingguan](docs/agen-setup.md)
- [Desain](docs/superpowers/specs/2026-12-11-difund-dashboard-design.md)
- [Rencana tahap 1](docs/superpowers/plans/2026-12-11-tahap-1-fondasi-dan-tarik-data.md)

Catatan: semua perintah `docker compose` dijalankan dari akar repo dengan `--env-file .env` (lihat panduan).

## Pengembangan

```bash
npm install
cp .env.example .env.local   # isi nilai uji
npm run dev                  # http://localhost:3000
npm test
npm run lint
npm run build
```
