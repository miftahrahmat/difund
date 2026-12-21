# Daftar cek sebelum diserahkan

Semua butir harus lulus. Kalau ada yang gagal, perbaiki, render ulang, cek ulang.

## Gambar dan tata letak

- [ ] Lembar kontak (`lembar_cek.sh`) dilihat di: frame 0,05 dtk, tengah caption masalah,
      cliffhanger, jawaban, jeda rasa, ajakan + tombol, kalimat penutup, penutup.
- [ ] Tiap klip lapangan berdurasi ≥ `d` adegannya (baris sukses `potong_klip.sh`); tidak ada ekor membeku.
- [ ] Frame pertama sudah berteks hook dan berlogo (tidak ada frame kosong/hitam di awal).
- [ ] Semua teks dan tombol di dalam y 270–1500, tidak saling bertabrakan, tidak menutupi wajah.
- [ ] Logo putih terlihat di kiri atas dari awal sampai akhir; tidak ada logo lain.
- [ ] Pergantian adegan di laporan `selesaikan.sh` cocok dengan rangka waktu `MULAI`
      (tidak ada potongan liar). Catatan: deteksinya hanya menangkap potongan tajam. Transisi
      gelap (cliffhanger) bisa tidak tercatat, dan ganti foto di tengah adegan (Ayat) tercatat
      sebagai potongan sah.
- [ ] `ffprobe`: 1080×1920, 30 fps, h264 + aac.

## Suara

- [ ] Loudness total -14 ± 1 LUFS, puncak ≤ -1,5 dBFS (loudnorm memakai -2 untuk ruang encode AAC).
- [ ] Loudness per rentang (narasi, jeda musik, penutup) selisihnya ≤ 3 LU. Bagian yang jauh
      lebih keras biasanya tanda suara terputar dua kali.
- [ ] Transkripsi narasi sama dengan naskah.
- [ ] Waktu kata di layar pas dengan suara (cek 2–3 frame di tengah kalimat: kata emas = kata
      yang sedang diucapkan).
- [ ] Musik sedih hilang di cliffhanger, efek transisi + musik harapan masuk tepat di adegan jawaban.

## Isi dan kepatuhan

- [ ] Semua foto penerima manfaat asli dari aset lapangan; foto sebelum/sesudah = orang yang sama.
- [ ] Tidak ada angka, nama daerah, harga atau klaim yang tidak ada di dokumen program.
- [ ] Dalil diperiksa dengan sumbernya.
- [ ] Sapaan "Anda" konsisten di narasi.
- [ ] Lisensi musik dibaca dan dicatat di dokumen copy.

## Yang diserahkan ke pengguna untuk diputuskan

Tulis di dokumen copy bagian "Perlu dicek sebelum tayang" dan ringkas di pesan:
1. Label AI di Meta (narasi suara AI).
2. Dengarkan narasi: apakah rasa suaranya sudah pas (agen tidak bisa menilainya).
3. Izin foto anak dari lembaga/wali, izin tokoh untuk iklan berbayar (bila ada tokoh).
4. Durasi: tawarkan versi 30 dtk untuk Story dan tes biaya.
5. Upload manual di Meta Ads Manager (Difund belum bisa membuat iklan video).
