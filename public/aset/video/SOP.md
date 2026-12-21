# SOP video iklan donasi Amal Sholeh (ringkas)

Kit ini membuat video iklan donasi vertikal 1080x1920 (satu berkas untuk Feed, Reels dan Story
Meta) dengan Remotion 4.0.549: foto/video lapangan, narasi AI Speko (Aoede), backsound
berlisensi, teks layar kata demi kata, dan logo Amal Sholeh.

Isi kit:

- `proyek/`: proyek Remotion siap pakai. Template `src/Iklan.tsx` (komposisi `Iklan`), huruf
  lokal di `public/font/` (lisensi `OFL.txt`), versi paket dipatok di `package-lock.json`.
- `skrip/`: alat bantu (potong foto dan klip, efek, narasi, lembar cek, master suara).
- `sop/`: aturan rinci. `naskah.md` (naskah dan rangka waktu), `suara.md` (narasi, backsound,
  mixing), `visual.md` (tata letak, cara mengadaptasi template), `cek-kualitas.md` (daftar cek
  sebelum diserahkan), `contoh-copy-iklan.md` (contoh dokumen copy iklan).

Musik tidak ikut di kit (lisensinya melarang dibagikan sebagai berkas lepas).

Aturan yang sama di kedua jalur:

- Penerima manfaat hanya dari foto/video asli lapangan; klaim harus jujur.
- Logo Amal Sholeh tampil dari frame pertama sampai akhir.
- Narasi dibuat dalam **satu** panggilan Speko untuk seluruh naskah, lalu dipotong.
- Render dengan `--concurrency=1`; master -14 LUFS, puncak ≤ -1,5 dBFS (loudnorm memakai -2 untuk ruang encode AAC),
  `+faststart` (`skrip/selesaikan.sh`).

## Jalur 1: Sesi Claude Code

Dipakai saat tim meminta video langsung di sesi Claude Code (skill `video-iklan-donasi`).
Skill itu memuat alur lengkap dan pelajaran dari revisi pengguna; kit ini sumber berkasnya.

1. Salin `proyek/` ke `<scratchpad>/video/<kampanye>/`, lalu `npm ci`.
2. Aset dari folder Drive yang diberikan pengguna (alat Google Drive).
3. Naskah dan rangka waktu: `sop/naskah.md`. Tunjukkan naskah ke pengguna bila kampanyenya baru.
4. Narasi Speko, potong dengan `skrip/vo_jeda.py` dan `skrip/vo_potong.py`, waktu kata dengan
   Whisper lokal (`skrip/stt.py`, `skrip/vo_kata.py`): `sop/suara.md`.
5. Backsound berlisensi yang diverifikasi sendiri: `sop/suara.md` bagian Backsound.
6. Logo: `.claude/skills/video-iklan-donasi/assets/logo-amalsholeh.png` → `public/v2/logo.png`.
7. Susun, cek frame (`skrip/lembar_cek.sh`), render, `skrip/selesaikan.sh`, lalu
   `sop/cek-kualitas.md`.
8. Serahkan MP4 dan dokumen copy iklan ke pengguna; unggah iklan tetap manual di Meta.

## Jalur 2: Agen Difund

Dipakai agen yang mengerjakan tugas `konten video` dari Difund. Langkah rinci, perintah unggah
dan penanganan galat ada di panduan agen Difund; berikut urutannya. Setelah langkah 2 semua
perintah dijalankan dari `proyek/`, jadi skrip dipanggil sebagai `../skrip/…`.

1. Cek alat: `python3 --version`, `ffprobe -version`, `ffmpeg -version`, Chromium
   `/opt/pw-browsers/chromium`, dan konektor Speko. Bila ada yang tidak ada, berhenti dan laporkan
   tanpa mengubah status tugas.
2. Unduh kit, pasang paket Node dan Python, buat folder kerja, lalu buat efek `grain.png` dan
   `transisi.wav` yang dimuat template (tanpa keduanya render gagal):

   ```bash
   B=https://indit.amalsholeh.com/aset/video
   curl -sSf $B/berkas.txt | while read -r f; do mkdir -p "$(dirname "$f")"; curl -sSfo "$f" "$B/$f"; done
   cd proyek && npm ci
   python3 -c "import numpy, soundfile" 2>/dev/null || pip install soundfile numpy
   mkdir -p vo public/v2
   python3 ../skrip/buat_efek.py public/v2
   ```

3. Ikuti storyboard yang sudah disetujui (naskah, adegan, suasana musik). Pilih dan unduh foto,
   lalu lihat dulu (`../skrip/lembar_foto.py`, `../skrip/crop_vertikal.py`).
   Klip video program (`klip` di detail program) dilihat dengan `../skrip/lembar_klip.py`, lalu rentang yang bagus
   dipotong dengan `../skrip/potong_klip.sh` (setelah `ADEGAN` final, `durasi-detik` ≥ `d` adegan) jadi adegan `<KlipVO>` (`sop/visual.md`, bagian "Adegan klip").
4. Narasi: satu panggilan Speko untuk seluruh naskah, lalu `audio_transcribe` dengan
   `synthesis_id` dan waktu per kata; tulis hasilnya persis ke `vo/kata-asli.json`. Potong dengan `../skrip/vo_jeda.py` dan `../skrip/vo_potong.py`.
   Waktu kata untuk `src/kata.json` diambil dari transkripsi Speko dengan
   `../skrip/vo_kata_speko.py` lewat `peta.json` tulisan `vo_potong.py` (Whisper tidak tersedia di
   lingkungan agen): `sop/suara.md` langkah 4–7.
5. Musik hanya dari Difund: daftar trek di `GET /api/agen/aset/musik`, unduh ke
   `public/v2/bgm.mp3` dari `GET /api/agen/aset/musik/<id>`; titik bagian sedih/harapan ada di
   daftar itu.
6. Logo dari `logo.amalsholeh` di detail program → `public/v2/logo.png`.
7. Isi `KONTEN`, `ADEGAN` dan teks di `src/Iklan.tsx` (`sop/visual.md`), `npx tsc --noEmit`.
8. Cek frame dengan `bash ../skrip/lembar_cek.sh Iklan look/cek <detik…>`, lalu render:
   `npx remotion render Iklan out/raw.mp4 --browser-executable=/opt/pw-browsers/chromium --codec=h264 --crf=18 --concurrency=1`.
9. `bash ../skrip/selesaikan.sh out/raw.mp4 out/hasil.mp4 …` (H.264, ±15–20 MB untuk 30 detik), lalu
   `sop/cek-kualitas.md`.
10. Unggah video, sampul, narasi dan waktu kata ke Difund, tulis `hasil`, lalu ajukan (lihat
    panduan agen).
