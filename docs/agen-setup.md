# Penyiapan agen analis mingguan

Panduan untuk pemilik. Agen hanya membaca bahan dan menulis laporan lewat API Difund. Ia tidak bisa membuat tugas atau mengubah iklan.

## 1. Isi `AGENT_TOKEN` di Coolify

1. Buat token acak di terminal: `openssl rand -hex 32`.
2. Di Coolify, buka aplikasi Difund, tab Environment Variables, isi `AGENT_TOKEN` dengan hasilnya.
3. Klik Redeploy.

Simpan token itu di tempat aman. Jangan menempelkannya di chat, repo, atau dokumen.

## 2. Buat environment cloud Claude

Buat environment bernama "Difund agen" dengan pengaturan berikut.

- Akses jaringan terbatas, host `indit.amalsholeh.com` diizinkan.
- Rahasia jaringan untuk host `indit.amalsholeh.com` berisi header `Authorization: Bearer <AGENT_TOKEN>` (isi dengan token dari langkah 1).
- Tanpa repo. Agen tidak perlu kode Difund.

## 3. Buat tugas terjadwal

Buat tugas terjadwal "Analisis mingguan Difund" di environment "Difund agen".

- Jadwal: setiap Senin sekitar 07.00 WIB.
- Sesi baru setiap kali jalan.
- Prompt:

```
Baca panduan di https://indit.amalsholeh.com/api/agen/panduan lalu jalankan bagian "Analisis mingguan" untuk semua program aktif.
```

## Pekerja tiga kali sehari

Buat tugas terjadwal kedua, "Pekerja Difund", di environment "Difund agen".

- Jadwal: sekitar 08.00, 13.00, dan 19.00 WIB.
- Sesi baru setiap kali jalan.
- Prompt:

```
Baca panduan di https://indit.amalsholeh.com/api/agen/panduan lalu jalankan bagian "Pekerja".
```

- Tambahkan konektor **Claude Meetings** pada tugas terjadwal ini lewat halaman pengaturannya di claude.ai. Konektor tidak bisa ditambahkan dari dalam sesi. Tanpa konektor itu, pekerja melewati pemrosesan rapat dan hanya mengerjakan tugas.
- Beri judul rapat iklan yang memuat kata "iklan", dan kirim Claude Meetings ke rapat itu.
- Pekerja hanya mengusulkan keputusan dan mengerjakan tugas. Pemilik yang mengonfirmasi keputusan serta menyetujui, merevisi, atau membatalkan tugas di Difund.

Uji setelah deploy Langkah 3a:

1. Catat satu keputusan lewat formulir di Difund.
2. Jalankan tugas terjadwal "Pekerja Difund" sekali ("Run now" atau "Jalankan sekarang").
3. Periksa bahwa sub-tugas muncul dan brief berstatus menunggu persetujuan.

## 4. Uji coba manual

Jalankan tugas terjadwal itu sekali dari daftar tugas terjadwal ("Run now" atau "Jalankan sekarang"). Setelah selesai, buka halaman Laporan di Difund dan periksa:

- laporan muncul untuk setiap program aktif yang punya kampanye;
- ringkasan sesi menyebut id laporan, program yang dilewati, dan galat bila ada.

Bila sesi melaporkan 401, periksa kembali token di Coolify dan di rahasia jaringan. Bila 503, `AGENT_TOKEN` belum terisi atau aplikasi belum di-redeploy.

## 5. Mematikan agen

Pilih salah satu:

- Kosongkan `AGENT_TOKEN` di Coolify lalu Redeploy. Semua endpoint agen langsung menolak permintaan.
- Nonaktifkan tugas terjadwal "Analisis mingguan Difund".
