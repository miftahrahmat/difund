# Iklan video Tebar Qur'an, versi 3

Format: 1080×1920 (9:16), 49,5 detik, satu file untuk Feed, Reels dan Story.
Teks penting ada di area y 270–1500, jadi tetap terbaca saat Feed memotongnya ke 4:5 dan tidak tertutup tombol Reels atau Story.
Visual: foto lapangan saja (aset lain opsional dan tidak dipakai).
Suara: narasi Speko (Gemini, suara Aoede) + backsound piano.
Logo Amal Sholeh: versi putih kecil di kiri atas sepanjang video, termasuk kartu penutup.
Loudness -14 LUFS, puncak -1,4 dBFS (standar Reels). Catatan: angka ini dari render versi 3 sebelum
`selesaikan.sh` memakai limiter -2; targetnya sekarang puncak ≤ -1,5 dBFS (lihat `cek-kualitas.md`).

## Alur cerita

| Detik | Bagian | Gambar | Narasi |
|---|---|---|---|
| 0–6,7 | **Hook** | Close-up mushaf yang sobek, kamera mundur dan memperlihatkan santri yang memegangnya | "Ini bukan buku bekas. Ini Al-Qur'an… yang mereka baca, setiap hari." |
| 6,7–16,3 | **Masalah** | Mushaf rapuh, santri mengaji dari mushaf lusuh (warna dingin, redup) | "Sampulnya rapuh. Halamannya lepas… satu per satu. Ada ayat yang sudah tak terbaca lagi. Tapi mereka… tetap mengaji." |
| 16,3–19,1 | **Cliffhanger** | Layar perlahan gelap | "Sampai suatu hari…" |
| 19,1–23,4 | **Jawaban** | Kilatan putih, santri yang sama dengan mushaf baru, lalu senyum anak-anak (warna hangat) | "Mushaf baru itu tiba. Lihat senyum mereka." |
| 23,4–26 | **Jeda rasa** | Kamera menyusuri santri desa yang mengangkat mushaf baru | Tanpa narasi, musik naik |
| 26–46,6 | **Ajakan** | Santri yang masih menunggu, anak-anak mengangkat mushaf baru, lalu kembali ke santri di awal. Tombol "Wakafkan Al-Qur'an Sekarang" muncul dari detik 30,9 | "Tapi di pelosok negeri, masih banyak yang menunggu giliran. Satu mushaf dari Anda, akan dibaca bertahun-tahun. Dan insyaAllah, setiap hurufnya… menjadi pahala yang terus mengalir. Jangan biarkan mushaf lusuh ini… menjadi satu-satunya Al-Qur'an mereka." |
| 46,6–49,5 | **Penutup** | Hadits + "Hadiahkan mushaf untuk santri di pelosok negeri" + tombol "Donasi Sekarang" | Musik naik |

Penutup memakai santri yang sama dengan pembuka, sehingga saat video berulang di Reels sambungannya terasa menyatu (loop).

## Teks iklan (Meta)

**Teks utama:**

Ini bukan buku bekas. Ini Al-Qur'an yang mereka baca setiap hari.

Sampulnya rapuh, halamannya lepas satu per satu. Tapi santri-santri ini tetap mengaji.

Di pelosok negeri, masih banyak yang menunggu giliran mendapat mushaf yang layak. Satu mushaf dari Anda akan dibaca bertahun-tahun, dan insyaAllah setiap hurufnya menjadi pahala yang terus mengalir.

Donasi Anda dipakai untuk mencetak Al-Qur'an, mengirimkannya ke daerah, dan menyalurkannya langsung ke santri.

"Sebaik-baik kalian adalah yang belajar Al-Qur'an dan mengajarkannya." (HR. Bukhari)

Wakafkan Al-Qur'an sekarang 👇

**Judul:** Jangan biarkan ini jadi satu-satunya Al-Qur'an mereka

**Deskripsi:** Wakaf Al-Qur'an untuk santri di pelosok negeri

**Tombol:** Donasi Sekarang

## 5 variasi hook untuk diuji

Ganti hanya 3 detik pertama dan teks utamanya. Bagian lain video tetap sama, jadi hasil uji bisa dibandingkan.

1. "Ini bukan buku bekas." (yang dipakai sekarang)
2. "Coba hitung, berapa halaman yang hilang dari mushaf ini?"
3. "Mushaf inilah yang mereka baca setiap pagi."
4. "Ayat yang ini… sudah tak terbaca lagi."
5. "Kapan terakhir Anda membuka Al-Qur'an yang sobek seperti ini?"

Yang diukur: tayangan 3 detik (hook rate), rata-rata durasi tonton, dan biaya per donasi. Likes tidak dipakai sebagai patokan.

## Musik dan lisensi

- **Backsound:** "Silent Descent", karya Eugenio Mininni, dari Mixkit.
  - Lisensi Mixkit Stock Music Free License: boleh dipakai untuk iklan online dan konten media sosial, gratis, tanpa wajib mencantumkan nama.
  - Tidak boleh: didaftarkan ke Content ID, dijual ulang sebagai musik, atau diputar di TV/radio.
  - Bagian sedih memakai piano dari awal lagu. Mulai momen "Mushaf baru itu tiba", musik pindah ke bagian lagu yang lebih megah dan bernuansa Timur Tengah.
  - Tidak ada drum atau beat, cocok untuk konten dakwah.
- **Kenapa bukan nasyid vokal:** paket nasyid tanpa alat musik yang berlisensi untuk iklan berbayar semuanya berbayar (sekitar $9–19 per bulan, misalnya Aswati Studio). Kalau lembaga ingin tanpa instrumen sama sekali, saya bisa ganti backsound-nya setelah paket itu dibeli.
- **Efek transisi** sebelum "Mushaf baru itu tiba" saya buat sendiri dengan kode.

## Perlu dicek sebelum tayang

1. **Suara AI.** Narasi dibuat dengan AI (Speko, Gemini Aoede). Saat upload di Meta, aktifkan label "AI info" atau konten digital yang dibuat/diubah AI. Tolong dengarkan juga apakah rasa suaranya sudah pas, karena saya tidak bisa menilai emosi suara secara langsung.
2. **Izin foto.** Foto anak-anak perlu izin dari pondok atau wali untuk dipakai di iklan berbayar.
3. **Kejujuran foto.** "Mushaf baru itu tiba" memakai foto santri yang sama sebelum dan sesudah menerima mushaf, jadi aman. Teks tidak menyebut nama daerah, harga per mushaf, atau angka penerima.
4. **Durasi.** 49,5 detik cocok untuk Reels dan Feed. Untuk Story (iklan dipotong per 15 detik) dan untuk tes biaya, sebaiknya ada juga versi 30 detik: hook → cliffhanger → jawaban → ajakan, tanpa jeda rasa.
5. **Upload manual.** Difund belum bisa membuat iklan video, jadi file ini diunggah langsung di Meta Ads Manager.
