# Langkah pemilik: konten gambar (langkah 4)

Panduan untuk pemilik setelah kode langkah 4 dideploy. Hasil konten gambar disimpan di Google Drive pemilik lewat Difund, jadi Difund butuh izin Drive.

## 1. Aktifkan Google Drive API

1. Buka Google Cloud Console, pilih proyek yang dipakai untuk OAuth Difund.
2. Buka APIs & Services, Library, cari **Google Drive API**, lalu klik Enable.

## 2. Redeploy di Coolify

Buka aplikasi Difund di Coolify. Pastikan `DIFUND_URL` berisi `https://indit.amalsholeh.com`, lalu klik Redeploy.

## 3. Keluar dan masuk lagi

1. Keluar dari Difund.
2. Masuk lagi dengan Google, dan centang izin Drive di layar persetujuan. Tanpa izin ini, foto dan penyimpanan hasil tidak berfungsi.

## 4. Isi data program

Di halaman Pengaturan, untuk tiap program isi:

- **Nama mitra**;
- **Budget** iklan;
- **Tanggal mulai** iklan;
- **Link konten**: folder Google Drive berisi foto dan video asli program. Foto dan video boleh langsung di folder itu atau di subfolder satu tingkat di bawahnya (misalnya per kategori); subfolder yang lebih dalam tidak dibaca. Simpan foto sebagai JPG, PNG, atau WebP (HEIC belum terbaca). Video berformat MP4 atau MOV, ukuran sampai 200 MB per berkas; video yang lebih besar perlu dikompres dulu.

Logo mitra bersifat opsional. Bila diunggah, desain memakai "logo Amal Sholeh × logo mitra". Bila tidak, hanya logo Amal Sholeh.

## 5. Beri tugas terjadwal akses Canva

Tugas terjadwal "Pekerja Difund" harus punya konektor Canva. Claude menyiapkan perubahan ini, dan Anda menyetujuinya.

## 6. Uji

1. Di Difund, buat keputusan yang rencananya memuat tugas `konten gambar`, lalu konfirmasi.
2. Jalankan tugas "Pekerja Difund" secara manual.
3. Buka kartu tugas: pastikan pratinjau gambar (1080×1080 dan 1080×1920), teks iklan, dan foto yang dipakai tampil, lalu coba **Setujui** atau **Minta revisi**.
