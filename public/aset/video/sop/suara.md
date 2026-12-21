# Suara: narasi, backsound, mixing

## Lingkungan Python

Semua skrip Python kit ini (`skrip/`) dijalankan dengan Python venv yang sama (whisper, soundfile, numpy).
Jalur agen tidak butuh Whisper: cukup `pip install soundfile numpy` (untuk `vo_potong.py` dan
`buat_efek.py`); `vo_kata_speko.py` hanya memakai pustaka bawaan Python.
Bila belum ada di `<scratchpad>/stt/`:

```bash
python3 -m venv <scratchpad>/stt
<scratchpad>/stt/bin/pip install faster-whisper soundfile numpy
```

Model `large-v3` (±3 GB) diunduh dari Hugging Face saat pertama dipakai. Untuk mengecek alur
saja pakai `--model small`; untuk `kata.json` final pakai `large-v3` (waktu kata lebih tepat).
Jalankan skrip dengan `<scratchpad>/stt/bin/python`.

## Narasi (Speko, Gemini Aoede)

1. Muat alat: `ToolSearch` dengan `select:mcp__Speko__audio_synthesize`.
2. Panggil **sekali** untuk seluruh naskah (baris dipisah baris kosong):

```json
{
  "body": {
    "text": "<naskah lengkap, satu baris naskah per paragraf>",
    "intent": { "language": "id-ID", "optimizeFor": "accuracy" },
    "voice": "Aoede",
    "model": "gemini-3.8-flash-lite-tts",
    "instructions": "<busur emosi, lihat di bawah>",
    "constraints": { "allowedProviders": { "tts": ["google-tts"] } }
  }
}
```

   Model di atas dipakai Desember 2026. Bila ditolak, cari model TTS Gemini yang tersedia dengan
   `mcp__Speko__voices_search` / `mcp__Speko__models_list`. Naskah 50 dtk (±100 kata) lolos dalam
   satu panggilan; naskah jauh lebih panjang belum pernah diuji.

   Instruksi yang dipakai di Tebar Qur'an (sesuaikan kalimat kuncinya):

   > Speak in natural Indonesian as a soft, warm female narrator of a heartfelt Islamic charity
   > documentary. Emotional arc: begin hushed, intimate and quietly sad, with gentle pauses at each
   > ellipsis and between sentences. At '<kalimat cliffhanger>' slow down and hold the suspense. At
   > '<kalimat jawaban>' let warmth and gentle joy come into the voice. From '<awal ajakan>' become
   > sincere and earnest, a heartfelt invitation. The last line is tender and pleading, slower,
   > almost breaking. Sincere and moving, never theatrical or salesy.

3. Hasilnya terlalu besar untuk konteks. Harness menyimpan audionya langsung sebagai
   `…/tool-results/mcp-Speko-blob-*.wav`. Path `mcp-Speko-blob-*.wav` ada di hasil; bila hasil
   terlalu besar dan disimpan harness sebagai berkas `.txt`, path itu ada di dalam berkas tersebut
   (`grep -o '[^"]*mcp-Speko-blob-[^"]*\.wav' <berkas.txt>`). Salin ke
   `vo/vo_full.wav` (`ffmpeg -i <blob> -ac 1 -ar 48000 vo/vo_full.wav`). Bila file blob tidak ada,
   pakai `skrip/vo_ambil.py <file-hasil> vo/vo_full.wav`. Catat `synthesis_id` untuk dokumen.
4. Transkripsi narasi penuh dengan Speko: muat `mcp__Speko__audio_transcribe`, panggil dengan
   `synthesis_id`, `word_timestamps: true` dan `language: "id-ID"`. Hasilnya muncul di percakapan:
   tulis JSON itu persis (seluruh objek, termasuk `words[{text, start_ms, end_ms}]`) ke
   `vo/kata-asli.json` dengan heredoc `cat > vo/kata-asli.json <<'JSON' … JSON`; bila harness
   menyimpannya sebagai berkas, salin berkas itu. Jangan merapikan atau mengetik ulang sebagian:
   di jalur agen berkas ini diunggah dan dipakai ulang saat revisi. Bandingkan teksnya
   dengan naskah kata demi kata. Kata yang salah ucap → perbaiki ejaan di naskah dan buat ulang
   **seluruh** narasi (bukan satu baris). Speko hanya menyimpan audio ±24 jam, jadi transkripsi
   segera setelah narasi dibuat. Di sesi Claude Code boleh juga `stt.py vo/vo_full.wav` (Whisper).
5. Titik potong: `vo_jeda.py vo/vo_full.wav` + waktu kata dari transkripsi. Tulis
   `potongan.json` (`{"A": [mulai, selesai], …}`), potong di tengah jeda.
6. `vo_potong.py vo/vo_full.wav potongan.json public/v2` → `A.wav…`, `durasi.json`, `peta.json`.
   Salin angka `durasi.json` ke `VO_DUR` di kode. Atempo default 1.06 mengimbangi Aoede yang
   cenderung lambat. `peta.json` mencatat bagian `vo_full.wav` yang tersisa di tiap potongan
   setelah jeda dirapatkan, beserta temponya.
7. Waktu per kata untuk teks layar (`src/kata.json`):
   - **Jalur agen (wajib) dan sesi (disarankan): Speko.** Tulis `vo/naskah.json`
     (`{"A": "teks naskah potongan A", …}`, ejaan dan tanda baca persis seperti yang akan tampil
     di layar), lalu
     `vo_kata_speko.py vo/kata-asli.json public/v2/peta.json vo/naskah.json src/kata.json`.
     Teks diambil dari naskah, waktunya dari Speko lewat `peta.json`. Baris `MASALAH: kata "…" di
     <ID> tidak cocok` berarti kata naskah itu tidak terdengar di transkripsi: waktunya ditebak
     (interpolasi). Dengarkan bagian itu; bila memang tidak diucapkan, buat ulang narasi. Baris
     `cek: "…" terdengar "…"` hanya pemberitahuan (waktunya tetap dipakai).
   - **Jalur sesi: boleh Whisper.** `vo_kata.py public/v2 src/kata.json A B C …`. Catatan uji
     Desember 2026 (Tebar 30 dtk): Whisper menaruh awal kata sesudah jeda 0,35–0,77 dtk terlalu
     cepat, sedangkan waktu Speko yang dipetakan meleset paling banyak 0,13 dtk dari awal bunyi.
8. Kalau perlu mengganti satu kalimat setelah pengguna mendengar: buat ulang seluruh narasi dengan
   instruksi yang sama, lalu ulangi langkah 4–7. Beri tahu pengguna bahwa warna suara tiap
   pembuatan sedikit berbeda.

## Backsound

Syarat: (a) lisensi dibaca langsung dari halaman lisensinya dan mengizinkan iklan online/media
sosial berbayar, (b) instrumental lembut tanpa drum/beat (pantas untuk konten dakwah), (c) punya
bagian tenang untuk masalah dan bagian yang naik untuk jawaban/ajakan.

- Sumber yang sudah terverifikasi: **Mixkit Stock Music Free License** (gratis, tanpa atribusi;
  boleh untuk "Online marketing ads" dan "Social Media video posts"; tidak boleh untuk CD/DVD,
  siaran TV/radio, game, dijual ulang sebagai musik, atau didaftarkan ke Content ID).
  Cek ulang lisensinya setiap kali: `node skrip/baca_halaman.js "https://mixkit.co/license/#musicFree" "Stock Music Free License"`.
- Cari lagu: `https://mixkit.co/free-stock-music/tag/<tag>/` (tag: sad, emotional, inspiring,
  piano, cinematic, middle-eastern …) atau `https://mixkit.co/free-stock-music/<kata-kunci>/`;
  baca halamannya dengan `baca_halaman.js` (daftar lagu ada di JSON-LD `MusicRecording`). Unduh
  pratinjau penuh: `curl -L -o public/v2/bgm.mp3 https://assets.mixkit.co/music/<id>/<id>.mp3`.
  Saring kandidat dengan `peta_musik.py` dan dengarkan alur keras-pelannya sebelum memilih.
- Lagu yang dipakai Tebar Qur'an: "Silent Descent" (Eugenio Mininni, Mixkit id 614):
  0–40 dtk piano sedih tenang, ±72–120 dtk memuncak bernuansa Timur Tengah.
- Pixabay sering menolak akses otomatis (403). Paket nasyid vokal tanpa alat musik yang
  berlisensi iklan berbayar (mis. Aswati Studio, ±$9–19/bulan) semuanya berbayar: tawarkan ke
  pengguna, jangan mengunduh nasyid dari YouTube atau sumber tanpa lisensi.
- Petakan lagu dengan `peta_musik.py bgm.mp3`, lalu isi `KONTEN.musikSedihMulai` (awal bagian
  tenang) dan `KONTEN.musikHarapanMulai` (awal swell) di template.
- Cantumkan judul, pencipta, sumber dan ringkasan lisensi di dokumen copy.

## Mixing (sudah ada di template)

| Lapisan | Mulai | Volume |
|---|---|---|
| Narasi per baris | `MULAI[adegan] + voAt` | 1.0 |
| Musik sedih (bagian tenang lagu) | 0 | dasar 1.0, turun ke 0.55 saat narasi (`tekanMusik`); hilang di cliffhanger (0,9–2,1 dtk adegan cliff) |
| Efek transisi | 1,2 dtk sebelum adegan jawaban | 0.55 |
| Musik harapan (`trimBefore` awal swell) | adegan jawaban | dasar 0.42, turun ke 0.2 saat narasi, ×1.45 di jeda rasa, ×1.35 di penutup, memudar 1,4 dtk terakhir |
| Suara asli klip video (bila dipakai) | adegan klip | 1.0; WAV hasil `potong_klip.sh` (`public/v2/<nama>.wav`) diputar dengan `<Audio>` di `Sequence` adegan klip, videonya tetap `muted`; musik turun ke 0.08. Bawaan: tanpa suara asli |

Setelah render, `selesaikan.sh` menormalkan master ke -14 LUFS, puncak ≤ -1,5 dBFS (loudnorm memakai -2 untuk ruang encode AAC).
