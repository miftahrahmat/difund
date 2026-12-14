# Konten video oleh agen (Tahap 1) — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Tujuan:** Agen Difund bisa membuat video iklan donasi dari tugas `konten video`, lalu pemilik meninjaunya di Difund. Alurnya: copy disetujui → storyboard disetujui → video dibuat → video ditinjau.

**Arsitektur:**
- **Jenis tugas baru `konten video`.** Alurnya digerbang copy dan storyboard yang sudah disetujui (`src/lib/tugas/alur.ts`).
- **Unggahan.** Agen mengunggah MP4, sampul, narasi dan waktu kata dalam satu permintaan multipart ke `POST /api/agen/tugas/<id>/video`. Difund memeriksanya di memori, lalu meneruskannya ke Google Drive.
  - **Server tidak menyimpan apa pun.** Tidak ada berkas yang ditulis ke disk server Coolify; berkas hanya singgah di memori selama permintaan.
  - Baris versinya dicatat di tab Konten.
- **Pemutaran.** Video diputar lewat rute bertanda `/api/berkas/video/<fileId>` yang mengalirkan potongan dari Drive sesuai header Range.
- **Kit video.** Template Remotion, skrip, huruf dan SOP dipindah dari skill ke `public/aset/video/`. Backsound disimpan di `aset-agen/musik/` dan disajikan lewat rute agen yang memakai token.

**Tech Stack:** Next.js 15.5 (App Router), TypeScript strict, zod 4, Vitest 5, googleapis 191 (Drive v3), Google Sheets (TabStore), Remotion 4.0.549, Python 3 + numpy/soundfile, ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-14-konten-video-agen-design.md` (disetujui pemilik 2026-12-14). Baca bersama rencana ini.

## Global Constraints

- Semua teks pengguna dan pesan galat berbahasa Indonesia. Komentar kode mengikuti gaya file sekitarnya.
- **Penyimpanan berkas hanya di Google Drive:** `Difund/Konten/<programId>/<tugasId>/`, nama berkas:
  - `v{n}-1080x1920.mp4`
  - `v{n}-1080x1920-sampul.jpg`
  - `v{n}-narasi.wav`
  - `v{n}-kata.json`

  Server tidak pernah menulis video ke disk (tidak ke `/data`, tidak ke `/tmp`).
- **Video:**
  - MP4 dengan kotak `ftyp`, 1080x1920, durasi 10–75 detik, maksimal 50 MB;
  - body seluruhnya maksimal 54 MB;
  - `durasi` di `data` harus sama dengan hasil baca server, selisih paling banyak 0,5 detik.
- **Berkas pendamping:**
  - sampul JPEG 1080x1920, maksimal 2 MB;
  - narasi WAV (RIFF/WAVE), maksimal 10 MB;
  - kataAsli JSON, maksimal 200 KB.
- **Gerbang alur (pesan galat persis):**
  - `storyboard video` dan `konten video` membutuhkan semua `copy` saudara yang tidak dibatalkan sudah `disetujui`.
  - `konten video` membutuhkan minimal satu `storyboard video` saudara yang `disetujui`. Pesannya: "Storyboard belum disetujui pemilik: kerjakan konten video setelah storyboard disetujui".
  - Saat unggah, `data.storyboardId` harus menunjuk storyboard saudara yang `disetujui`.
- **Batas sub-tugas:** `MAKS_SUB_TUGAS` = 16, pesan "Sub-tugas maksimal 16".
- **Kolom baru di tab Konten** (di ujung kanan, urut): `media`, `sampul_file_id`, `narasi_file_id`, `kata_file_id`, `storyboard_id`, `durasi`, `musik`, `suara`. `media` kosong dibaca `gambar`.
- **Tanda tangan tautan video** memakai kunci berkas yang sama dengan awalan `video:`.
- **Rute video:**
  - melayani `video/mp4` hingga 60 MB, ditambah `audio/wav` dan `application/json` hingga 10 MB;
  - header: `Accept-Ranges: bytes`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=300`.
- **Iklan Meta tetap hanya dari gambar:** `materiIklan("konten video")` mengembalikan `null`, dan `validasi.ts` tidak diubah.
- **Musik hanya dari `aset-agen/musik/`** lewat rute agen. Tidak ada berkas musik di `public/`.
- **Remotion dipatok 4.0.549** (`remotion`, `@remotion/cli`, `@remotion/media`, `@remotion/fonts`). Tanpa `@remotion/google-fonts` di kit.
- **Render agen:** `--browser-executable=/opt/pw-browsers/chromium --concurrency=1`. Master -14 LUFS, true peak -1,5 dBFS, `+faststart`.
- **Tidak mengubah tugas terjadwal maupun lingkungan "Difund agen".**

## Review Focus

1. **Unggahan tanpa `Content-Length` (chunked) yang melewati 54 MB** harus dihentikan dengan 413 begitu batas terlewati, tanpa membaca sisanya. Tes ada di Task 6.
2. **Header Range yang tidak biasa:**
   - `bytes=-500` (akhiran) dan `bytes=0-` dilayani 206;
   - `bytes=500-` di luar ukuran mendapat 416;
   - beberapa rentang (`bytes=0-1,5-9`) dilayani 200 berkas utuh.

   Tes ada di Task 5.
3. **Baris Konten lama (13 kolom)** tetap terbaca sebagai `gambar`, dan alur konten gambar tidak berubah:
   - `simpanKonten` menolak tugas `konten video`;
   - `simpanVideo` menolak `konten gambar`.

   Tes ada di Task 2 dan Task 4.
4. **Revisi lalu ajukan tanpa unggah baru** ditolak 409 untuk `konten video`; unggahan setelah revisi diterima. Tes ada di Task 1.
5. **MP4 tanpa faststart** (kotak `moov` di akhir berkas) tetap terbaca ukuran dan durasinya. Tes ada di Task 3.

---

### Task 1: Jenis tugas `konten video` dan gerbang alur

**Files:**
- Modify: `src/lib/tugas/types.ts`, `src/lib/tugas/schema.ts`, `src/lib/tugas/alur.ts`
- Test: `tests/lib/tugas/alur.test.ts` (atau berkas alur yang sudah ada di `tests/lib/tugas/`), `tests/lib/aksi/types.test.ts` bila ada; bila tidak, tambahkan kasus ke tes `materiIklan` yang ada.

**Interfaces:**
- Produces:
  - `JENIS_TUGAS` memuat `"konten video"` (setelah `"storyboard video"`);
  - `export async function pastikanStoryboardDisetujui(r: Repos, t: Pick<Tugas, "id" | "keputusanId" | "indukId">, storyboardId?: string): Promise<void>`;
  - `MAKS_SUB_TUGAS = 16`.

- [ ] **Step 1: Tulis tes yang gagal.** Pakai repos palsu yang sudah dipakai tes alur sekarang.
  - `storyboard video` ke `dikerjakan` dengan copy saudara `menunggu persetujuan` → `AlurTidakBoleh` "Copy belum disetujui pemilik…".
  - `konten video` ke `dikerjakan`:
    - tanpa storyboard saudara → pesan storyboard (Global Constraints);
    - dengan storyboard `revisi` saja → pesan yang sama;
    - dengan storyboard `dibatalkan` saja → pesan yang sama;
    - dengan satu storyboard `disetujui` dan copy `disetujui` → berhasil.
  - `konten video` ke `menunggu persetujuan` tanpa baris Konten setelah revisi terakhir → "Unggah konten dulu lewat …". Dengan baris Konten yang `dibuat` setelah revisi → berhasil.
  - `pastikanStoryboardDisetujui(r, t, "sb_lain")`, dengan `sb_lain` bukan saudara atau belum `disetujui` → "Storyboard tidak ditemukan atau belum disetujui".
  - Sub-tugas ke-17 → "Sub-tugas maksimal 16".
  - `materiIklan("konten video")` → `null`.

- [ ] **Step 2:** `npx vitest run tests/lib/tugas` → FAIL.

- [ ] **Step 3: Implementasi.**
  - `pastikanCopyDisetujui`: pesannya dibuat umum, "Copy belum disetujui pemilik: kerjakan setelah tugas copy disetujui". Perbarui tes lama yang mencocokkan teks lama.
  - `ubahTugasAgen`: gerbang copy berlaku untuk `konten gambar`, `storyboard video` dan `konten video`. Gerbang storyboard berlaku untuk `konten video` (status `dikerjakan`/`menunggu persetujuan`). `pastikanKontenSudahDiunggah` berlaku untuk `konten gambar` dan `konten video`.

- [ ] **Step 4:** `npx vitest run tests/lib/tugas tests/lib/aksi` → PASS. Lalu `npx tsc --noEmit`.

- [ ] **Step 5:** Commit: `git commit -m "tugas: jenis konten video, gerbang storyboard dan copy, batas sub-tugas 16"`.

### Task 2: Kolom video di tab Konten

**Files:**
- Modify: `src/lib/konten/types.ts`, `src/lib/konten/repo.ts`, `src/lib/konten/simpan.ts` (isi `media: "gambar"`)
- Test: `tests/lib/konten/repo.test.ts`

**Interfaces:**
- Produces:
  - `type MediaKonten = "gambar" | "video"`;
  - `Konten` ditambah `media: MediaKonten`, `sampulFileId: string`, `narasiFileId: string`, `kataFileId: string`, `storyboardId: string`, `durasi: number` (0 untuk gambar), `musik: string`, `suara: string`;
  - `KONTEN_HEADER` diperpanjang dengan 8 kolom di Global Constraints.

- [ ] **Step 1: Tes gagal.**
  - Baris 13 kolom (format lama) → `media === "gambar"`, `durasi === 0`, field video `""`.
  - `appendMany` lalu `list` baris video → semua field kembali sama.
  - Header yang ditulis sama persis dengan 21 nama kolom.

- [ ] **Step 2:** `npx vitest run tests/lib/konten/repo.test.ts` → FAIL.

- [ ] **Step 3: Implementasi** di `parseKonten` dan `kontenRow`. `media` di luar `gambar`/`video` dibaca `gambar`. `durasi` dibaca dengan `Number`; nilai bukan angka menjadi 0.

- [ ] **Step 4:** `npx vitest run tests/lib/konten` → PASS (`simpan.test.ts` ikut hijau setelah `simpanKonten` mengisi field baru).

- [ ] **Step 5:** Commit: `"konten: kolom media dan berkas video di tab Konten"`.

### Task 3: Pembaca MP4, WAV dan sampul

**Files:**
- Create: `src/lib/konten/media.ts`
- Create: `tests/fixtures/video/` berisi:
  - `uji-1080x1920-12s.mp4` (faststart);
  - `uji-1080x1920-12s-moovakhir.mp4`;
  - `uji-1080x1350-12s.mp4`;
  - `uji-1080x1920-5s.mp4`;
  - `uji-narasi.wav` (0,5 detik).

  Semua dibuat dengan ffmpeg dari `lavfi` (`color=c=black:s=WxH:r=30`, `anullsrc`, `-c:v libx264 -crf 51 -preset ultrafast`). Ukuran berkas di bawah 100 KB. Perintahnya dicatat di `tests/fixtures/video/README.md`.
- Test: `tests/lib/konten/media.test.ts`

**Interfaces:**
- Produces:
  - `export function bacaMp4(buf: Buffer): { lebar: number; tinggi: number; durasi: number } | null`. Durasi dalam detik dari `mvhd` (versi 0 dan 1). Lebar dan tinggi dari `tkhd` trek video pertama (nilai 16.16 dibulatkan). Kotak `ftyp` wajib di awal berkas; selain itu `null`.
  - `export function adalahWav(buf: Buffer): boolean` (RIFF….WAVE).

- [ ] **Step 1: Tes gagal.**
  - Keempat MP4 menghasilkan ukuran dan durasi yang benar, selisih durasi kurang dari 0,1 detik. Berkas moov-di-akhir dibaca sama dengan versi faststart.
  - Buffer PNG → `null`.
  - Buffer kosong → `null`.
  - MP4 yang dipotong di tengah `moov` → `null` (tanpa melempar).
  - `adalahWav` benar untuk fixture WAV dan salah untuk MP4.

- [ ] **Step 2:** FAIL.

- [ ] **Step 3: Implementasi** penelusur kotak:
  - ukuran 32-bit, ukuran 64-bit (`size == 1`), dan `size == 0` (sampai akhir berkas);
  - masuk ke `moov` → `trak` → `mdia` → `hdlr` (`vide`) untuk memilih trek;
  - setiap pembacaan dibatasi panjang buffer.

  Tanpa dependensi baru.

- [ ] **Step 4:** PASS.

- [ ] **Step 5:** Commit: `"konten: baca ukuran dan durasi MP4 tanpa ffmpeg"`.

### Task 4: Gateway Drive untuk berkas besar, dan `simpanVideo`

**Files:**
- Modify: `src/lib/drive/gateway.ts`, `src/lib/drive/fakeGateway.ts`
- Create: `src/lib/konten/musik.ts`, `src/lib/konten/video.ts`
- Test: `tests/lib/drive/gateway-api.test.ts`, `tests/lib/konten/video.test.ts`

**Interfaces:**
- Produces (gateway):
  - `unggah` tetap. Bila `data.length > 5 * 1024 * 1024`, `unggah` memakai unggah resumable Drive:
    1. `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true` lewat `auth.request`, dengan metadata `{ name, parents }`;
    2. satu `PUT` ke URL `Location`;
    3. mengembalikan `{ id }`.
  - `metaBerkas(fileId): Promise<{ nama: string; mimeType: string; ukuran: number }>`: 404 menjadi `BerkasTidakDitemukan`.
  - `aliranBerkas(fileId: string, rentang?: { awal: number; akhir: number }): Promise<ReadableStream<Uint8Array>>`: `files.get alt=media` dengan `responseType: "stream"` dan header `Range: bytes=awal-akhir` bila ada. Hasilnya diubah ke Web stream (`Readable.toWeb`).
- Produces (konten):
  - `TREK_MUSIK: readonly { id: string; judul: string; suasana: string; sumber: string; lisensi: string; diperiksa: string; sedihMulai: number; harapanMulai: number; berkas: string }[]`. Satu entri awal:

    ```
    {
      id: "mixkit-614",
      judul: "Silent Descent",
      suasana: "haru, harapan",
      sumber: "https://mixkit.co/free-stock-music/",
      lisensi: "Mixkit Stock Music Free License",
      diperiksa: "2026-12-14",
      sedihMulai: 0,
      harapanMulai: 71.2,
      berkas: "mixkit-614.mp3",
    }
    ```

  - `parseDataVideo(raw: unknown): { ok: true; data: DataVideo } | { ok: false; error: string }`, dengan `DataVideo = { teks: { utama; judul; deskripsi; cta }; fotoDipakai: string[]; musik: string; suara: string; durasi: number; storyboardId: string }`. Batas teks dan `memuatDataPribadi` sama dengan `src/lib/konten/schema.ts` (pakai ulang potongan skemanya). `musik` harus id di `TREK_MUSIK`, `suara` 1–100 karakter, `durasi` 10–75, `storyboardId` wajib.
  - `simpanVideo(d: { repos: Repos; drive: DriveGateway }, tugasId: string, input: { video: Buffer; sampul: Buffer; narasi: Buffer; kataAsli: Buffer; data: DataVideo }): Promise<{ versi: number; konten: Konten } | null>`. Melempar `KontenDitolak` (pesan 400) atau `AlurTidakBoleh` (409).

- [ ] **Step 1: Tes gagal** (`video.test.ts`, dengan fake Drive dan Sheets).
  - Kasus berhasil (fixture 12 detik): empat berkas di folder `Konten/<programId>/<tugasId>` dengan nama sesuai Global Constraints, satu baris Konten `media: "video"` versi 1, unggah kedua menjadi versi 2.
  - Ditolak 400 (`KontenDitolak`):
    - video 1080x1350;
    - video 5 detik;
    - `durasi` 13 untuk video 12 detik;
    - sampul PNG atau JPEG yang bukan 1080x1920 (pakai `ukuranGambar`);
    - sampul lebih dari 2 MB;
    - narasi bukan WAV;
    - kataAsli bukan JSON atau lebih dari 200 KB;
    - video lebih dari 50 MB.
  - Ditolak 409 (`AlurTidakBoleh`):
    - tugas `konten gambar`;
    - tugas `menunggu persetujuan`;
    - storyboardId milik storyboard `revisi`.
  - `simpanKonten` untuk tugas `konten video` → `AlurTidakBoleh`.
  - Tidak ada berkas di Drive bila salah satu pemeriksaan gagal.

  Di `gateway-api.test.ts`: `unggah` 6 MB memanggil `auth.request` (POST resumable lalu PUT) dan tidak memanggil `files.create`; `unggah` 1 MB tetap memakai `files.create`; `aliranBerkas` meneruskan header `Range`.

- [ ] **Step 2:** FAIL.

- [ ] **Step 3: Implementasi.** Urutan `simpanVideo` sama dengan `simpanKonten`:
  1. tugas;
  2. status;
  3. `pastikanCopyDisetujui`;
  4. `pastikanStoryboardDisetujui(r, tugas, data.storyboardId)`;
  5. periksa semua berkas;
  6. versi berikutnya;
  7. unggah;
  8. `appendMany`.

  Galatnya dibungkus seperti `simpanKonten`. Fake gateway mendapat `metaBerkas` dan `aliranBerkas` (memotong buffer sesuai rentang).

- [ ] **Step 4:** `npx vitest run tests/lib/konten tests/lib/drive` → PASS.

- [ ] **Step 5:** Commit: `"konten: simpan video ke Drive dengan unggah resumable"`.

### Task 5: Tautan dan rute pemutaran video

**Files:**
- Modify: `src/lib/drive/tautan.ts`
- Create: `src/lib/drive/rentang.ts`, `src/app/api/berkas/video/[fileId]/route.ts`
- Test: `tests/lib/drive/tautan.test.ts`, `tests/lib/drive/rentang.test.ts`, `tests/api/berkas-video.test.ts`

**Interfaces:**
- Produces:
  - `buatTautanVideo(fileId: string, now?: number): string` menghasilkan `${DIFUND_URL}/api/berkas/video/<id>?exp&sig`, dengan tanda dari `tanda("video:" + fileId, exp)`.
  - `periksaTandaVideo(fileId, exp, sig, now?): boolean`.
  - `bacaRentang(header: string | null, ukuran: number): { jenis: "utuh" } | { jenis: "sebagian"; awal: number; akhir: number } | { jenis: "tidak-terpenuhi" }`.

- [ ] **Step 1: Tes gagal.**
  - `bacaRentang` untuk ukuran 1000:

    | Header | Hasil |
    |---|---|
    | `null` | utuh |
    | `bytes=0-` | 0–999 |
    | `bytes=100-199` | 100–199 |
    | `bytes=900-5000` | 900–999 |
    | `bytes=-200` | 800–999 |
    | `bytes=1000-` | tidak-terpenuhi |
    | `bytes=0-1,5-9` | utuh |
    | `items=0-1` | utuh |
    | `bytes=abc` | utuh |

  - Tanda video tidak sah untuk rute gambar, dan tanda gambar tidak sah untuk rute video.
  - Rute (mock `createGoogleDriveGateway`):
    - tanda salah → 403;
    - MP4 tanpa Range → 200 dengan `Content-Length`, `Accept-Ranges: bytes`, `Content-Type: video/mp4`;
    - `Range: bytes=0-99` → 206, `Content-Range: bytes 0-99/<ukuran>`, isi 100 byte;
    - `bytes=<ukuran>-` → 416 dengan `Content-Range: bytes */<ukuran>`;
    - mimeType `image/png` → 404;
    - MP4 70 MB → 404;
    - `audio/wav` 1 MB → 200;
    - `GoogleNotConnectedError` → 503 "Berkas sedang tidak bisa diambil".

- [ ] **Step 2:** FAIL.

- [ ] **Step 3: Implementasi.** Rute mengalirkan `aliranBerkas` langsung ke `Response` tanpa `Buffer`. Rute gambar `/api/berkas/[fileId]` tidak disentuh.

- [ ] **Step 4:** `npx vitest run tests/lib/drive tests/api/berkas-video.test.ts tests/api/berkas.test.ts` → PASS.

- [ ] **Step 5:** Commit: `"berkas: rute video bertanda dengan dukungan Range"`.

### Task 6: Rute unggah video dan daftar konten agen

**Files:**
- Modify: `src/lib/agen/body.ts`, `src/app/api/agen/tugas/[id]/konten/route.ts` (GET)
- Create: `src/app/api/agen/tugas/[id]/video/route.ts`
- Test: `tests/api/agen-video.test.ts`, `tests/api/agen-konten.test.ts`

**Interfaces:**
- Consumes: `parseDataVideo`, `simpanVideo` (Task 4); `buatTautanVideo` (Task 5).
- Produces:
  - `bacaBodyTerbatas(request: Request, maks: number): Promise<{ ok: true; data: Buffer } | { ok: false; response: Response }>`. Menolak lebih dulu bila `content-length` > `maks`. Bila tidak, membaca `request.body` per potongan dan berhenti dengan 413 `{ error: "Body terlalu besar" }` begitu jumlahnya melewati `maks`.
  - `POST /api/agen/tugas/<id>/video`:
    - `MAKS_BODY_VIDEO = 54 * 1024 * 1024`;
    - body dibaca dengan `bacaBodyTerbatas`, lalu `new Response(buf, { headers: { "content-type": <asal> } }).formData()`;
    - bagian `video`, `sampul`, `narasi`, `kataAsli` (File) dan `data` (string JSON).
  - Respons:
    - 201 `{ versi, konten }`;
    - 400 untuk bagian yang hilang ("Bagian video wajib ada", dan seterusnya), `data` yang bukan JSON, dan `KontenDitolak`;
    - 404 untuk tugas yang tidak ada;
    - 409 untuk `AlurTidakBoleh`;
    - 401 lewat `agentGuard`.
  - GET konten: baris `media === "video"` mendapat `url`, `urlSampul`, `urlNarasi` dan `urlKata` dari `buatTautanVideo` (Task 5), selain `buatTautanBerkas`. Baris gambar tidak berubah.

- [ ] **Step 1: Tes gagal**, dengan `simpanVideo` di-mock seperti `agen-konten.test.ts`.
  - Tanpa token → 401.
  - Multipart sah → 201 dan `simpanVideo` dipanggil dengan Buffer yang sama.
  - `content-length: 60000000` → 413 tanpa memanggil `simpanVideo`.
  - Body `ReadableStream` 55 MB tanpa `content-length` → 413, dan stream dibatalkan sebelum habis dibaca (hitung potongan yang ditarik).
  - Tanpa bagian `narasi` → 400 "Bagian narasi wajib ada".
  - `data` bukan JSON → 400.
  - `AlurTidakBoleh` → 409.
  - GET: baris video memuat `urlSampul` dengan `/api/berkas/video/`.

- [ ] **Step 2:** FAIL.

- [ ] **Step 3:** Implementasi.

- [ ] **Step 4:** `npx vitest run tests/api/agen-video.test.ts tests/api/agen-konten.test.ts` → PASS.

- [ ] **Step 5:** Commit: `"api agen: unggah video multipart dengan batas 54 MB"`.

### Task 7: Musik di balik token agen

**Files:**
- Create:
  - `aset-agen/musik/mixkit-614.mp3`: unduh dari `https://assets.mixkit.co/music/614/614.mp3` dan periksa dengan `ffprobe`;
  - `aset-agen/musik/LISENSI.md`;
  - `src/app/api/agen/aset/musik/route.ts`;
  - `src/app/api/agen/aset/musik/[id]/route.ts`.
- Modify: `deploy/Dockerfile` (tahap `run`: `COPY --from=build --chown=difund:difund /app/aset-agen ./aset-agen`), dan `next.config.ts` bila diperlukan supaya berkas ikut di dev/standalone. Rute membaca dari `path.join(process.cwd(), "aset-agen/musik", berkas)`.
- Test: `tests/api/agen-musik.test.ts`, `tests/aset-musik.test.ts`

**Interfaces:**
- Consumes: `TREK_MUSIK` (Task 4).
- Produces:
  - `GET /api/agen/aset/musik` → `{ musik: TREK_MUSIK tanpa "berkas" }`;
  - `GET /api/agen/aset/musik/<id>` → MP3 (`audio/mpeg`, `Content-Length`), 404 untuk id yang tidak dikenal. Tidak membaca jalur dari input pengguna, hanya dari `TREK_MUSIK`.

- [ ] **Step 1: Tes gagal.**
  - Rute: tanpa token → 401; daftar memuat `mixkit-614` dengan `harapanMulai: 71.2`; `GET …/mixkit-614` → 200 dengan byte awal MP3 (`ID3` atau `0xFFFx`); `GET …/..%2Fpackage.json` → 404.
  - `aset-musik.test.ts`: setiap entri `TREK_MUSIK` punya berkas di `aset-agen/musik/` dan bagiannya di `LISENSI.md` (id, lisensi, tanggal diperiksa). `public/` tidak berisi `.mp3`.

- [ ] **Step 2:** FAIL.

- [ ] **Step 3:** Implementasi. Pastikan Docker build menyalin folder: jalankan `docker build -f deploy/Dockerfile .` bila docker tersedia; bila tidak, catat di laporan.

- [ ] **Step 4:** PASS.

- [ ] **Step 5:** Commit: `"aset agen: backsound berlisensi lewat rute bertoken"`.

### Task 8: Halaman tugas memutar video

**Files:**
- Modify: `src/lib/konten/paket.ts`, `src/app/(admin)/tugas/[id]/page.tsx`, `src/components/tugas/TugasView.tsx`
- Create: `src/components/tugas/PaketVideo.tsx`
- Test: `tests/lib/konten/paket.test.ts`

**Interfaces:**
- Produces:
  - `type VersiVideo = { versi: number; dibuat: string; url: string; urlSampul: string; durasi: number; musik: string; suara: string; driveFileId: string; teks: { utama; judul; deskripsi; cta }; fotoDipakai: string[] }`;
  - `susunPaketVideo(konten: Konten[], tautan: (fileId: string) => string, judulMusik: (id: string) => string): VersiVideo[]`: hanya baris `media === "video"`, versi terbaru dulu. `musik` berisi judul dan sumber, contoh "Silent Descent (Mixkit)".
  - `susunPaket` mengabaikan baris video.

- [ ] **Step 1: Tes gagal.**
  - Campuran baris gambar dan video: `susunPaket` hanya gambar, `susunPaketVideo` hanya video, urut versi turun.
  - Id musik yang tidak dikenal ditampilkan apa adanya.

- [ ] **Step 2:** FAIL.

- [ ] **Step 3: Implementasi.**
  - Pemutar sesuai sketsa spec 7.4: `<video controls playsInline preload="metadata" poster={urlSampul} className="mx-auto max-h-[480px] w-auto max-w-full">`.
  - Daftar teks, durasi "N detik", musik, dan suara dengan label "(AI)".
  - Tautan "Buka di Drive".
  - Pengingat persis di atas form persetujuan, hanya untuk tugas `konten video` berstatus `menunggu persetujuan`: "Video memakai suara AI. Dengarkan sampai habis, dan pastikan izin foto orang yang wajahnya jelas."
  - `page.tsx` memuat paket video untuk `konten video` dengan pola `try`/`galatPaket` yang sama.

- [ ] **Step 4:**
  - `npx vitest run tests/lib/konten`, `npx tsc --noEmit`, `npx eslint src` → bersih.
  - Jalankan `npm run dev` bila bisa dijalankan tanpa kredensial. Bila tidak bisa, catat di laporan bahwa tampilan diperiksa di produksi oleh pemilik.

- [ ] **Step 5:** Commit: `"tugas: putar video dan pengingat suara AI di halaman tugas"`.

### Task 9: Kit video di `public/aset/video/`, satu sumber dengan skill

**Files:**
- Pindahkan (`git mv`) dari `.claude/skills/video-iklan-donasi/`:
  - `scripts/*` → `public/aset/video/skrip/`;
  - `references/*.md` → `public/aset/video/sop/`;
  - `assets/contoh/IklanTebarQuran.tsx` → `public/aset/video/proyek/src/Iklan.tsx`;
  - `assets/contoh/Root.tsx` → `public/aset/video/proyek/src/Root.tsx`;
  - `assets/contoh/kata.json` → `public/aset/video/proyek/src/kata.json`;
  - `assets/contoh/copy-iklan.md` → `public/aset/video/sop/contoh-copy-iklan.md`.
- Create:
  - `public/aset/video/proyek/package.json`, `package-lock.json`, `tsconfig.json`, `remotion.config.ts`;
  - `public/aset/video/proyek/public/font/*.woff2` dan `OFL.txt` (dari `@fontsource/plus-jakarta-sans`, `@fontsource/lora`, `@fontsource/noto-naskh-arabic`; hanya bobot dan gaya yang dipakai template);
  - `public/aset/video/SOP.md`;
  - `public/aset/video/berkas.txt`.
- Modify:
  - `.claude/skills/video-iklan-donasi/SKILL.md`: semua jalur ke `public/aset/video/…`; `$SKILL/scripts` menjadi `$KIT/skrip`, dengan `KIT=<repo>/public/aset/video`;
  - `selesaikan.sh`: `-movflags +faststart`, dan crf/bitrate yang menghasilkan 15–25 MB untuk 30 detik;
  - `.claude/skills/video-iklan-donasi/assets/logo-amalsholeh.png` tetap.
- Test: `tests/aset-video.test.ts`

**Interfaces:**
- Produces:
  - `berkas.txt` berisi satu jalur relatif per baris (`proyek/…`, `skrip/…`, `sop/…`, `SOP.md`), tanpa `node_modules`.
  - Agen mengunduh kit dengan:

    ```bash
    B=https://indit.amalsholeh.com/aset/video
    curl -sSf $B/berkas.txt | while read -r f; do mkdir -p "$(dirname "$f")"; curl -sSfo "$f" "$B/$f"; done
    ```

  - `SOP.md` punya dua jalur: "Sesi Claude Code" dan "Agen Difund".

- [ ] **Step 1: Tes gagal** (`aset-video.test.ts`, pola `aset-desain.test.ts`):
  - setiap berkas di `berkas.txt` ada;
  - setiap `staticFile("font/…")` atau `url` huruf di `Iklan.tsx` ada di `berkas.txt`;
  - `proyek/package.json` mematok keempat paket Remotion persis `4.0.549` dan tidak memuat `@remotion/google-fonts`;
  - tidak ada `.mp3` di `public/aset/video/`.

- [ ] **Step 2:** FAIL.

- [ ] **Step 3: Implementasi.** Template memuat huruf lokal dengan `loadFont` dari `@remotion/fonts` dan `staticFile`. Tambahkan `Iklan.tsx` ke `eslint` ignore bila perlu (`public/aset/video/**` mengikuti aturan `.claude/**`).

- [ ] **Step 4: Verifikasi.**
  - `npx vitest run tests/aset-video.test.ts tests/aset-desain.test.ts` → PASS.
  - Di salinan kit di scratchpad: `npm ci` lalu `npx tsc --noEmit` → bersih.
  - Render still frame 60 dan 900 dengan aset Tebar lama. Bandingkan dengan render versi Google Fonts: PSNR ≥ 40 dB (`ffmpeg -lavfi psnr`).

- [ ] **Step 5:** Commit: `"kit video: template, skrip, huruf lokal dan SOP disajikan Difund"`.

### Task 10: Waktu kata dari Speko

**Files:**
- Modify: `public/aset/video/skrip/vo_potong.py`
- Create: `public/aset/video/skrip/vo_kata_speko.py`
- Modify: `public/aset/video/sop/suara.md`, `public/aset/video/berkas.txt`

**Interfaces:**
- Produces:
  - `vo_potong.py` menulis `<outdir>/peta.json`: `{ "<ID>": { "tempo": number, "ruas": [[srcAwal, srcAkhir, dstAwal], …] } }`. `src` dalam detik di wav penuh, `dst` dalam detik di potongan sebelum atempo. Tiap ruas mencatat sisa audio setelah jeda dirapatkan.
  - `python3 vo_kata_speko.py <kata-asli.json> <peta.json> <naskah.json> <keluar kata.json>`:
    - `kata-asli.json` adalah keluaran Speko `words[{text,start_ms,end_ms}]`;
    - `naskah.json` berbentuk `{ "<ID>": "teks naskah" }`;
    - waktu dipetakan ke `(dstAwal + (t − srcAwal)) / tempo`; waktu di dalam jeda yang dibuang dijepit ke batas ruas;
    - teks diambil dari naskah dengan penyejajaran kata (abaikan tanda baca dan kapital);
    - keluaran `{ "<ID>": [["kata", mulai, selesai], …] }`, sama dengan bentuk dari `vo_kata.py`;
    - kata naskah tanpa pasangan dicetak `MASALAH: kata "<kata>" di <ID> tidak cocok` dan diberi waktu interpolasi.
  - `vo_kata_speko.py --uji` menjalankan assert bawaan pada data sintetis: dua ruas, tempo 1,06, satu kata di jeda, satu kata salah dengar.

- [ ] **Step 1:** Tulis `--uji` lebih dulu, lalu jalankan `python3 vo_kata_speko.py --uji` → gagal.

- [ ] **Step 2:** Implementasi, lalu `--uji` → "OK".

- [ ] **Step 3: Verifikasi nyata** di sesi yang punya Speko:
  1. Buat narasi baru (`audio_synthesize`, Aoede, naskah Tebar 30 detik dari `sop/naskah.md`).
  2. `audio_transcribe` dengan `synthesis_id` dan `word_timestamps: true`.
  3. Potong dengan `vo_potong.py --jeda 0.3`.
  4. Jalankan `vo_kata_speko.py`, lalu `vo_kata.py` (Whisper) pada potongan yang sama.
  5. Selisih waktu mulai kata yang berpasangan: median ≤ 80 ms, maksimum ≤ 200 ms. Catat angkanya di laporan.

- [ ] **Step 4:** Perbarui `sop/suara.md` (jalur agen: Speko transkripsi; jalur sesi: boleh Whisper) dan `berkas.txt`. `npx vitest run tests/aset-video.test.ts` → PASS.

- [ ] **Step 5:** Commit: `"kit video: waktu kata dari transkripsi Speko lewat peta potongan"`.

### Task 11: Panduan agen

**Files:**
- Modify: `src/lib/agen/panduan.ts`
- Test: `tests/lib/agen/panduan.test.ts`, `tests/api/agen-panduan.test.ts`

**Interfaces:**
- Consumes: rute dari Task 6, 7 dan 9; aturan dari spec bagian 4, 5 dan 7.5.

- [ ] **Step 1: Tes gagal.** Panduan memuat:
  - `konten video` di daftar jenis;
  - judul bagian "## Mengerjakan konten video";
  - `POST /api/agen/tugas/<id>/video`;
  - `/aset/video/berkas.txt`;
  - `/api/agen/aset/musik`;
  - `--browser-executable=/opt/pw-browsers/chromium`;
  - "Storyboard belum disetujui pemilik";
  - "menunggu storyboard disetujui";
  - "konektor Speko belum dipasang";
  - isi wajib storyboard: "Naskah narasi lengkap", "Adegan berurutan", "Suasana musik".

  Panduan juga tidak lagi menyuruh mengerjakan `storyboard video` di sesi yang sama sebelum copy disetujui.

- [ ] **Step 2:** FAIL.

- [ ] **Step 3: Implementasi.**
  - Ubah baris sub-tugas (urutan brief → copy → storyboard video → konten video; satu pasang per varian video).
  - Pisahkan `storyboard video` dari daftar "kerjakan langsung di sesi yang sama" dan beri gerbang copy seperti konten gambar.
  - Tambahkan "## Mengerjakan konten video" dengan 11 langkah spec 7.5:
    - perintah unduh kit;
    - `npm ci`;
    - panggilan Speko (voice Aoede, model `gemini-3.8-flash-lite-tts`, google-tts, id-ID; berkas blob di `tool-results/mcp-Speko-blob-*.wav`, cadangan `skrip/vo_ambil.py`);
    - `audio_transcribe`;
    - `vo_potong.py`;
    - `vo_kata_speko.py`;
    - render;
    - `selesaikan.sh`;
    - `lembar_cek.sh`;
    - `curl -F` (`video=@hasil.mp4;type=video/mp4`, `sampul=@sampul.jpg;type=image/jpeg`, `narasi=@vo-asli.wav;type=audio/wav`, `kataAsli=@kata-asli.json;type=application/json`, `data=<data.json`);
    - `hasil` dan ajukan.
  - Aturan revisi (narasi dipakai ulang dari `urlNarasi`/`urlKata` di `GET …/konten` bila kata narasi tidak berubah).
  - Galat:

    | Galat | Tindakan |
    |---|---|
    | 409 storyboard/copy | biarkan `antre`, sebut di akhir sesi |
    | 413 | turunkan bitrate, kirim sekali lagi |
    | 400 ukuran/durasi | render ulang |
    | 409 Google | berhenti, laporkan |
    | 5xx | `GET …/konten` dulu |
    | `ffmpeg` atau Chromium tidak ada | berhenti, laporkan |

  - Iklan baru dan kampanye baru tetap dari konten gambar.

- [ ] **Step 4:** `npx vitest run tests/lib/agen tests/api/agen-panduan.test.ts` → PASS.

- [ ] **Step 5:** Commit: `"panduan agen: storyboard menunggu copy, mengerjakan konten video"`.

### Task 12: Uji ujung ke ujung dan pemeriksaan penuh

**Files:** tidak ada kode baru. Hasilnya dicatat di laporan.

- [ ] **Step 1: Pemeriksaan penuh.** `npx tsc --noEmit`, `npx eslint .`, `npx vitest run` → semua hijau. Catat jumlah tes.

- [ ] **Step 2: Jalankan bagian "Mengerjakan konten video" persis seperti panduan**, di folder scratchpad baru.
  - Kit diunduh dari `npx serve public` lokal (ganti `B=` ke `http://localhost:<port>/aset/video`).
  - Musik diambil dari `aset-agen/musik/` lokal.
  - Foto dari aset Tebar yang ada di scratchpad.
  - Narasi baru dari Speko.
  - Render 30 detik.

  Periksa:
  - `bacaMp4` (lewat `npx tsx -e`) → 1080x1920, durasi ±0,5 detik dari `ffprobe`;
  - ukuran 15–25 MB;
  - `ffmpeg ebur128` → -14 ±1 LUFS, true peak ≤ -1,5 dBFS;
  - `moov` sebelum `mdat` (faststart).

- [ ] **Step 3: Kirim video hasil Step 2 ke pemilik untuk didengar.** Catat bahwa unggah ke Drive dan pemutaran di halaman tugas baru teruji di produksi setelah pemilik redeploy. Tidak ada kredensial Google di sesi pembangun.

- [ ] **Step 4:** Push branch `claude/gracious-keller-ktu92w`. Merge ke main hanya dengan izin pemilik.

## Setelah dipasang (dikerjakan pemilik)

1. Tambahkan konektor Speko ke tugas terjadwal "Pekerja Difund".
2. Redeploy Coolify.
3. Uji satu tugas `konten video` sungguhan:
   - unggahan 15–25 MB sampai ke Drive;
   - video bisa diputar dan digeser di halaman tugas.

   Bila unggahan ditolak 413 oleh proxy, catat batasnya di spec dan turunkan target ukuran.
