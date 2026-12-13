# Catatan pelaksanaan: kampanye baru dan pemantauan iklan

Rencana: `2026-12-13-kampanye-dan-pemantauan-iklan.md`. Spec: `../specs/2026-12-13-kampanye-dan-pemantauan-iklan-design.md`.

Setiap tugas diperiksa oleh pemeriksa terpisah. Seluruh cabang lalu diperiksa sekali lagi, dan perbaikannya ikut diperiksa. Catatan ini menyimpan keputusan yang diambil pelaksana atas nama pemilik, serta temuan kecil yang ditunda.

## Keputusan yang diambil

Urutannya sesuai waktu. Tiap butir menyebut apa yang terjadi bila keputusan itu salah.

1. **Pesan 403 di `…/perubahan` dibuat spesifik.** Contohnya "lebih dari 20%" dan "iklan aktif terakhir", tidak satu pesan umum "kirim usulan <jenis>". Semua pesan tetap mengarahkan ke usulan. Bila salah: cukup ubah teks.
2. **Perubahan `tugas/actions.ts` diterima.** Tipe `DepsArsip` diperluas dan kata "Tayangkan" dipakai untuk kampanye baru. Bila salah: kecil sekali.
3. **Trailer commit dari subagen boleh menyebut modelnya sendiri.** Bila salah: tidak ada dampak.
4. **Commit tiap tugas langsung di-push ke cabang kerja.** Bila salah: tidak ada dampak.
5. **Spec mengalahkan brief.**
   - Perubahan yang dibatalkan pemilik tetap dihitung dalam batas 72 jam.
   - Jenis perubahan yang tidak diizinkan dijawab 403, bukan 400.
   - Bila salah: agen menerima 403, bukan 400. Ini tidak berbahaya.
6. **Ada kunci per program di dalam satu proses.** Kunci ini menjaga urutan pemeriksaan, penulisan ke Meta, lalu pencatatan.
   - Ini benar selama Difund berjalan di satu container.
   - Bila nanti lebih dari satu container, kunci hanya berlaku per container.
7. **Batalkan memakai kunci program yang sama dengan agen.** Bila salah: tidak ada dampak.
8. **Batalkan jeda membandingkan `status` iklan itu sendiri.** Bila ad set atau kampanye induknya dijeda belakangan, iklan dinyalakan tetapi tetap tidak tayang. Ini tidak berbahaya.
9. **Usulan ganda (409) dicek per objek, apa pun jenisnya.** Bila salah: agen menunggu pemilik memutuskan usulan sebelumnya.
10. **`perubahanTerakhir` menghitung perubahan yang dibatalkan.** Bila salah: agen menunggu lebih lama sebelum bertindak pada objek itu.
11. **`hasilMeta3/7` menghitung semua kampanye program, termasuk yang dijeda.** Tujuannya agar sebanding dengan `transaksi`, yang mencakup semua saluran. Bila salah: rasio kepercayaan sedikit meleset.
12. **Waktu pembatalan memulai ulang jam 72.** Kolom `dibatalkan_pada` ditambahkan. Bila salah: agen menunggu sampai 72 jam lebih lama setelah pemilik membatalkan.
13. **`pelacakan.belanjaMeta3` ditambahkan untuk pemeriksaan piksel mati.** Cakupannya sama dengan `hasilMeta3`. Bila salah: ada satu field tambahan.
14. **`transaksi` bernilai 0 tidak membatalkan pemeriksaan kepercayaan.** Data dianggap tidak bisa dipercaya: agen hanya melapor, tanpa perubahan dan tanpa usulan. Bila salah: agen diam sehari pada program yang tarikan datanya memang gagal.
15. **Gelombang perbaikan dari tinjauan akhir.**
    - I1: penulisan yang hasilnya tidak jelas.
    - I2: Tayangkan ulang menghitung anggaran kampanye dua kali.
    - I3: ad set di bawah anggaran kampanye.
    - M1, M2, M4, M6, M8, M9.
    - Bila salah: diff sedikit lebih besar.
16. **Empat hal ditunda ke tindak lanjut** (lihat di bawah). Pemeriksa menilai keempatnya tidak pernah menambah belanja.
17. **Delapan hal yang tidak dinilai pemeriksa akhir diterima sesuai spec.**
    - Aksi pemilik tidak terkena plafon.
    - Jeda tidak punya batas 72 jam.
    - Ambang angka adalah keputusan pemilik.
    - Bila salah: perubahan besar yang disetujui pemilik hanya bergantung pada penilaian pemilik.
18. **Status keempat `belum pasti` di PerubahanAgen.** Spec 5.2 dan 5.3 sudah disesuaikan. Bila salah: kode lama (sebelum perbaikan) akan mengabaikan baris ini bila dikembalikan.

## Tindak lanjut setelah merge

- **M3:** plafon belum menghitung anggaran seumur hidup (lifetime budget) yang ACTIVE.
- **M5:** menyimpan daftar Kampanye di Pengaturan bisa menghapus kampanye yang baru dibuat Difund. Perlu peringatan, atau penggabungan saat simpan.
- **M7:** bila panggilan insights 1096 hari gagal, seluruh `…/pantau` menjadi 502. Sebaiknya hanya `sejakDibuat` yang turun ke kosong.
- **Belum ada sinyal kesegaran `transaksi`.** Usulannya: tambah `pelacakan.transaksiSampai`, dan panduan menganggap data basi sebagai tidak dapat dipercaya.

## Temuan kecil yang ditunda

**Kampanye baru dan kartu**
- Tes "ID disimpan segera" tidak bisa membedakan penyimpanan langsung dari penyimpanan saat gagal.
- Catatan pengganti CTA (LEARN_MORE) hilang bila hanya penyimpanan terakhir yang gagal.
- `.slice(0,200)` pada nama iklan bisa memotong pasangan surrogate.
- Respons Meta yang hilang menggandakan objek PAUSED.
- Baris RUTE ganda di tes kartu, dan pratinjau yang terduplikasi.
- Perkiraan 14 hari di kartu belum dites.
- `RincianRingkas` bernilai null untuk kampanye baru.

**PerubahanAgen dan Batalkan**
- `waktu` dibandingkan sebagai teks.
- `?sejak` memakai tanggal UTC dan hanya `waktu`.
- Kode Graph 100 selalu dibaca sebagai "bukan milik program".
- Galat saat mencatat galat menyembunyikan galat asli.
- Body array atau teks mendapat pesan yang salah.
- Bila tulis Meta berhasil tetapi pembaruan baris Batalkan gagal, baris tetap `berhasil`.
- Kunci tertahan bila permintaan Meta tidak pernah selesai (dibatasi timeout).

**Tampilan**
- Pembacaan PerubahanAgen ikut `Promise.all` halaman, jadi galat Sheets mengosongkan beranda dan halaman iklan.
- Tombol Batalkan belum punya aria-label per baris.
- Ada tiga pemformat tanggal.
- Belum ada tes komponen atau halaman.
- Halaman nyata belum dibuka di browser, termasuk catatan amber untuk baris `belum pasti`.

**Usulan**
- `createMany` lalu `simpanRencana` tidak atomik, jadi bisa tersisa tugas yatim.
- Pengecekan ganda melewatkan tugas Meta terbuka yang belum punya aksi.
- Ada balapan antara cek dan tulis pada POST bersamaan.
- Helper label ada di modul yang berat.

**Pantau**
- Galat jaringan atau timeout Meta menjadi 500.
- Tes belum memeriksa `until` tiap jendela.
- Anggaran lifetime terbaca null.
- `sejakDibuat` dibatasi 1096 hari.
- `pantau` tidak menghitung aksi `diproses`, sedangkan penjaga 72 jam menghitungnya.

**Panduan**
- Aturan "jangan ulangi perubahan yang dibatalkan" tidak punya batas waktu.
- Dasar perhitungan 1,5× rata-rata belum dirinci.
- Program yang pikselnya terus menghitung lebih akan terus "hanya lapor".
- Baris 26 kurang tepat: keputusan pemantauan juga melahirkan tugas tingkat atas.

**Perbaikan akhir**
- Pemeriksaan galat tidak jelas hanya melihat kode. Galat 5xx atau `is_transient` dengan kode lain langsung menjadi `gagal` tanpa dibaca ulang.
- `ubah anggaran` milik pemilik yang timeout tetap `gagal`.
- Tulisan Meta yang terlambat, setelah dibaca ulang, lolos dari penjaga.
- Jalur 502 yang tidak pasti tidak menulis Log.
- Belum ada tes "append gagal maka tidak menulis ke Meta".
- Tayangkan bisa terjadi dua kali bila kunci tertahan lebih dari 120 detik (aman diulang).
