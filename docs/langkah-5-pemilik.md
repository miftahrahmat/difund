# Langkah pemilik: pasang di Meta (langkah 5)

Panduan untuk pemilik setelah kode langkah 5 dideploy. Mulai langkah ini, Difund bisa membuat iklan (PAUSED), menayangkannya, menjeda iklan, dan mengubah anggaran di Meta, tetapi hanya setelah kamu menekan tombolnya. Agen tidak pernah mengubah Meta.

## 1. Token System User Meta

1. Di Business Settings, buka System User yang dipakai Difund, lalu buat token baru (**Generate New Token**) dengan izin:
   - `ads_management`
   - `ads_read`
   - `pages_read_engagement`
   - `pages_show_list`
   - `business_management`
2. Di Business Settings, beri System User akses ke **Page** program (tugas "Create ads" atau "Advertise") dan ke **akun Instagram** program.
3. Bila token dibuat ulang, ganti `META_ACCESS_TOKEN` di Coolify, lalu klik Redeploy.

## 2. Isi ID Page dan ID akun Instagram

Di halaman **Pengaturan**, untuk tiap program isi:

- **ID Page Facebook** (wajib untuk memasang iklan). Buka Page di Facebook, lalu **Tentang** (About), **Transparansi Halaman**, dan salin ID Halaman. Bisa juga dilihat di Business Settings, **Accounts → Pages**.
- **ID akun Instagram** (opsional). Lihat di Business Settings, **Accounts → Instagram accounts**. Bila dikosongkan, iklan tayang dengan identitas Page saja.
- **URL tujuan** (opsional). Bila kosong, iklan mengarah ke halaman program di amalsholeh.com. Agen hanya boleh memakai URL `https:` di host amalsholeh.com atau host URL tujuan ini.

## 3. Periksa blok "Akses Meta"

Masih di Pengaturan program, blok **Akses Meta** menampilkan izin `ads_management`, nama Page, dan @username Instagram. Ketiganya harus terisi tanpa galat. Bila ada galat, cek langkah 1 dan 2.

## 4. Alur pemakaian

1. Setujui konten gambar di kartu tugasnya.
2. Agen menyiapkan tugas iklan baru (ad set, nama iklan, CTA).
3. Buka kartu tugas itu di `/tugas/<id>`, tekan **"Siapkan di Meta"**. Difund membuat iklan berstatus PAUSED dan menampilkan pratinjau feed dan story.
4. Periksa pratinjau, lalu tekan **"Tayangkan"** dan konfirmasi. Hanya tombol ini yang membuat iklan ACTIVE.

Jeda iklan dan ubah anggaran memakai satu tombol **"Setujui & jalankan"**. Bila Meta menolak, kartu menampilkan pesannya dan tombol **"Coba lagi"**; kegagalan juga muncul di beranda sebagai **"Aksi Meta"**. Bila tugas direvisi atau dibatalkan setelah iklan PAUSED dibuat, Difund mengarsipkan iklan itu lebih dulu.

## 5. Catatan

- Iklan pertama sebaiknya di ad set yang anggarannya kecil.
- Periksa di Ads Manager bahwa gambar feed dan story tampil di tempat yang benar.
- Bila Meta menolak creative dua ukuran, laporkan pesannya.
