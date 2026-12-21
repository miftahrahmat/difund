# Klip video dari Link konten Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agen video Difund bisa membaca klip MP4/MOV di Link konten program (termasuk subfolder langsungnya) dan memakainya sebagai adegan di video iklan.

**Architecture:** Gateway Drive mendapat `daftarVideo`; satu fungsi `daftarAsetKonten` membaca daftar subfolder sekali lalu mendaftar foto dan klip. `GET /api/agen/program/<id>` mengirim `klip` dengan tautan aliran bertanda yang sudah ada (`buatTautanVideo`, rute `/api/berkas/video/<id>` yang batasnya naik ke 200 MB). Kit video mendapat dua skrip ffmpeg (lihat klip, potong klip) dan komponen adegan klip di template Remotion; panduan agen menjelaskan alurnya.

**Tech Stack:** Next.js 15.5 App Router, TypeScript strict, zod 4, googleapis Drive v3, Vitest (hanya `tests/**/*.test.ts`, environment node, impor relatif tanpa alias; tes komponen memakai `createElement` + `renderToStaticMarkup`). Kit: Remotion 4.0.549 (`OffthreadVideo` dari `remotion`), Python 3, bash, ffmpeg/ffprobe.

**Spec:** `docs/superpowers/specs/2026-12-21-klip-video-konten-design.md` (disetujui pemilik 2026-12-21).

## Global Constraints

- Branch `claude/gracious-keller-ktu92w`. Pesan commit berbahasa Indonesia, diakhiri baris atribusi dari pengingat sesi. Jangan menulis nama model di kode, komentar, dokumen, atau pesan commit.
- Tanpa dependensi baru (npm atau pip). Semua teks antarmuka, pesan galat, SOP, dan panduan berbahasa Indonesia.
- Jenis video: persis `video/mp4` dan `video/quicktime`. Batas ukuran klip: `200 * 1024 * 1024` bita (`MAKS_KLIP`). Daftar klip maks 30 (`MAKS_KLIP_DAFTAR`), terbaru dulu, jatah dibagi rata antarfolder dengan `bagiJatah` yang ada. Foto tetap maks 60.
- Hanya folder Link konten dan subfolder satu tingkat di bawahnya; daftar subfolder (`daftarSubfolder`, maks `MAKS_SUBFOLDER` = 20) dibaca sekali per permintaan.
- Galat saat mendaftar video tidak boleh menghapus daftar foto.
- Klip tidak pernah disimpan di server Difund: diunduh agen lewat aliran `/api/berkas/video/<id>`.
- Suara asli klip mati secara bawaan (`OffthreadVideo` selalu `muted`); bila dipakai, diputar lewat `<Audio>` terpisah sesuai `sop/suara.md`.
- `fotoDipakai` paket video maks 20 item (foto dan klip); konten gambar tetap maks 10 dengan pesan lama.
- Kit: setiap berkas baru wajib tercantum di `public/aset/video/berkas.txt` (dikunci `tests/aset-video.test.ts`).
- Setelah tiap task: `npx vitest run <berkas tes task>`; sebelum commit terakhir task: `npx vitest run`, `npx tsc --noEmit`, dan `npx eslint src tests` bersih.

## Review Focus

1. Drive gagal saat mendaftar video, tetapi foto berhasil: `foto` tetap terisi dan `klipGalat` menjelaskan galatnya (Task 2, Task 4).
2. Klip di atas 200 MB: tetap tampil di `klip` dengan `url: null` dan `catatan` "Terlalu besar ...", dan rute aliran menjawab 404 untuk berkas itu (Task 3, Task 4).
3. Video baru diunggah dan Drive belum memprosesnya (tanpa `videoMediaMetadata`): `durasi: null`, tanpa galat (Task 1).
4. Folder hanya berisi video (seperti "06. [Makkah]"): `foto` kosong dengan `fotoGalat`, `klip` terisi dengan `klipGalat` kosong (Task 4).
5. Klip mendatar, klip ponsel berotasi, dan rentang yang melewati akhir klip: `potong_klip.sh` menghasilkan 1080x1920 tegak, atau berhenti dengan `MASALAH` tanpa menulis berkas setengah jadi (Task 6).

---

### Task 1: `daftarVideo` di gateway Drive

**Files:**
- Modify: `src/lib/drive/gateway.ts`, `src/lib/drive/fakeGateway.ts`
- Test: `tests/lib/drive/gateway-api.test.ts`, `tests/lib/drive/gateway.test.ts`

**Interfaces:**
- Produces (di `gateway.ts`):
  - `export const MIME_VIDEO = ["video/mp4", "video/quicktime"] as const;`
  - `export const MAKS_KLIP = 200 * 1024 * 1024;`
  - `export type VideoDrive = BerkasDrive & { durasi: number | null };` (`durasi` detik dari `videoMediaMetadata.durationMillis / 1000`, dibulatkan 1 desimal; `null` bila tidak ada)
  - `export function kueriVideo(folderId: string): string` — sama dengan `kueriGambar` tetapi memakai `MIME_VIDEO`.
  - Method `DriveGateway.daftarVideo(folderId: string, maks: number): Promise<VideoDrive[]>` — komentar: "Hanya MP4 dan MOV, bukan yang di tempat sampah, terbaru dulu." Tanpa batas ukuran (pembatasan di Task 4).
- Fake: `daftarVideo` memfilter `MIME_VIDEO` seperti `daftarGambar`; `durasi` dari opsi baru `createFakeDriveGateway({ durasiVideo?: Record<string, number> })` dengan kunci nama berkas, bawaan `null`.

- [ ] **Step 1: Tes gagal.** Di `gateway-api.test.ts`, `describe("daftarVideo")`:
  - `files.list` dipanggil dengan `q` = `"'f1' in parents and (mimeType = 'video/mp4' or mimeType = 'video/quicktime') and trashed = false"`, `fields` = `"files(id,name,mimeType,size,modifiedTime,videoMediaMetadata(durationMillis))"`, `orderBy` `"modifiedTime desc"`, `pageSize` = maks, `supportsAllDrives` dan `includeItemsFromAllDrives` true.
  - Data `[{ id: "v1", name: "a.mp4", mimeType: "video/mp4", size: "10706629", modifiedTime: "2026-12-21T04:56:00Z", videoMediaMetadata: { durationMillis: "12345" } }, { id: "v2", name: "b.mov", mimeType: "video/quicktime", size: "5" }]` menjadi `[{ id: "v1", nama: "a.mp4", mimeType: "video/mp4", ukuran: 10706629, diubah: "2026-12-21T04:56:00Z", durasi: 12.3 }, { id: "v2", nama: "b.mov", mimeType: "video/quicktime", ukuran: 5, diubah: "", durasi: null }]`.
  - Di `gateway.test.ts`: `kueriVideo("a'b")` meng-escape kutip menjadi `'a\\'b' in parents`.
- [ ] **Step 2:** `npx vitest run tests/lib/drive/gateway-api.test.ts tests/lib/drive/gateway.test.ts` → FAIL (`daftarVideo` tidak ada).
- [ ] **Step 3:** Implementasi di `gateway.ts` (dibungkus `petakanGalatDrive` lewat pembungkus generik yang ada) dan `fakeGateway.ts`.
- [ ] **Step 4:** Tes yang sama → PASS; `npx tsc --noEmit` bersih (semua mock `DriveGateway` di tes yang memakai `as never` tidak terpengaruh).
- [ ] **Step 5:** Commit "Daftar video di gateway Drive".

### Task 2: `daftarAsetKonten` (foto dan klip dalam satu bacaan)

**Files:**
- Rename: `src/lib/drive/fotoKonten.ts` → `src/lib/drive/asetKonten.ts` (`git mv`); `tests/lib/drive/fotoKonten.test.ts` → `tests/lib/drive/asetKonten.test.ts`
- Modify: `src/app/api/agen/program/[id]/route.ts` (hanya impor dan panggilan, supaya build tetap hijau; bentuk respons diubah di Task 4)

**Interfaces:**
- Consumes: `daftarVideo`, `VideoDrive` (Task 1).
- Produces (di `asetKonten.ts`; `bagiJatah` dan `MAKS_SUBFOLDER` tetap diekspor, `daftarFotoKonten` dihapus):
  - `export type FotoKonten = BerkasDrive & { folder: string };`
  - `export type KlipKonten = VideoDrive & { folder: string };`
  - `export async function daftarAsetKonten(drive: Pick<DriveGateway, "daftarGambar" | "daftarVideo" | "daftarSubfolder">, folderId: string, maks: { foto: number; klip: number }): Promise<{ foto: FotoKonten[]; klip: KlipKonten[]; klipGalat: string }>`
  - Urutan dan pembagian jatah untuk klip sama persis dengan foto (folder utama dulu, subfolder urut nama, terbaru dulu di tiap kelompok, `bagiJatah`). Galat dari `daftarSubfolder` atau `daftarGambar` dilempar seperti sekarang. Galat dari `daftarVideo` ditangkap: `klip: []`, `klipGalat: safeMessage(err)` (dari `src/lib/safeMessage`); bila berhasil `klipGalat: ""`.

- [ ] **Step 1: Tes gagal.** Pindahkan tes lama ke `asetKonten.test.ts` dan ubah ke `daftarAsetKonten(..., { foto: 60, klip: 30 })` (pemeriksaan foto tetap sama). Tambah:
  - `"klip dari folder utama dan subfolder, dengan folder asal"`: fake dengan `b.mp4` di utama dan `c.mov` di subfolder `"06. [Makkah]"` → `klip` berisi keduanya, `folder` `""` lalu `"06. [Makkah]"`; berkas `.mp4` tidak masuk `foto`, foto tidak masuk `klip`.
  - `"daftarSubfolder dipanggil sekali"`: mock `vi.fn` menghitung satu panggilan.
  - `"jatah klip dibagi rata"`: tiga folder masing-masing 20 klip, `klip: 30` → 10 per folder.
  - `"galat video tidak menghapus foto"`: `daftarVideo` menolak dengan `new Error("kuota")` → `foto` tetap terisi, `klip` `[]`, `klipGalat` `"kuota"`.
- [ ] **Step 2:** `npx vitest run tests/lib/drive/asetKonten.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi; di route, ganti `daftarFotoKonten(drive, id, MAKS_FOTO)` dengan `(await daftarAsetKonten(drive, id, { foto: MAKS_FOTO, klip: 30 })).foto` untuk sementara, dan tambahkan `daftarVideo: vi.fn().mockResolvedValue([])` ke mock gateway di `tests/api/agen-program.test.ts`.
- [ ] **Step 4:** `npx vitest run tests/lib/drive tests/api/agen-program.test.ts` → PASS.
- [ ] **Step 5:** Commit "Foto dan klip Link konten dalam satu bacaan".

### Task 3: Rute aliran menerima klip sampai 200 MB

**Files:**
- Modify: `src/app/api/berkas/video/[fileId]/route.ts`
- Test: `tests/api/berkas-video.test.ts`

**Interfaces:**
- Consumes: `MAKS_KLIP` (Task 1).
- Produces: `BATAS["video/mp4"] = MAKS_KLIP`, `BATAS["video/quicktime"] = MAKS_KLIP`; batas WAV dan JSON tidak berubah.

- [ ] **Step 1: Tes gagal.** Ganti kasus "MP4 70 MB: 404 ..." menjadi `"MP4 dan MOV di atas 200 MB: 404; WAV dan JSON di atas 10 MB: 404"` (`ukuran: 200 * MB + 1`). Tambah `"MP4 150 MB: 200"` dan `"MOV 20 MB: 200 dengan Content-Type video/quicktime dan Accept-Ranges bytes"`.
- [ ] **Step 2:** `npx vitest run tests/api/berkas-video.test.ts` → FAIL.
- [ ] **Step 3:** Ubah `BATAS`; perbarui komentar batas.
- [ ] **Step 4:** Tes yang sama → PASS.
- [ ] **Step 5:** Commit "Rute aliran video menerima klip sampai 200 MB".

### Task 4: `klip` di detail program untuk agen, dan teks pemilik

**Files:**
- Modify: `src/app/api/agen/program/[id]/route.ts`, `src/components/ProgramForm.tsx`, `src/lib/config/types.ts`, `docs/langkah-4-pemilik.md`
- Test: `tests/api/agen-program.test.ts`

**Interfaces:**
- Consumes: `daftarAsetKonten` (Task 2), `MAKS_KLIP` (Task 1), `buatTautanVideo` (ada).
- Produces: respons `GET /api/agen/program/<id>` menambah `klip` dan `klipGalat` (setelah `fotoWeb`). Tiap item `{ id, nama, folder, url, durasi, ukuran, diubah, catatan }`:
  - `ukuran` ≤ `MAKS_KLIP`: `url` = `buatTautanVideo(id)`, `catatan` `""`.
  - Di atas: `url` `null`, `catatan` = `` `Terlalu besar (${Math.round(ukuran / MB)} MB); kompres di bawah 200 MB lalu unggah ulang ke folder` ``.
- `klipGalat`, persis:
  - tanpa Link konten: `"Link konten belum diisi di Pengaturan"`;
  - tanpa video: `"Folder Link konten dan subfolder langsungnya tidak berisi video MP4 atau MOV (subfolder yang lebih dalam tidak dibaca)."`;
  - galat Drive (foto dan video sama-sama gagal): `safeMessage(e)`, sama dengan `fotoGalat`;
  - galat video saja: `klipGalat` dari `daftarAsetKonten`.
- Teks pemilik: petunjuk Link konten di `ProgramForm.tsx` menjadi "Tautan folder Google Drive berisi foto dan video asli program. Foto (JPG, PNG, WebP) dan video (MP4, MOV) di subfolder langsungnya (misalnya per kategori) ikut dibaca." Butir Link konten di `docs/langkah-4-pemilik.md` menyebut video MP4/MOV sampai 200 MB; komentar `folderKontenId` di `types.ts` menyebut foto dan video.

- [ ] **Step 1: Tes gagal** di `agen-program.test.ts`:
  - `"klip Link konten: tautan aliran bertanda, folder, durasi"`: `daftarVideo` memberi satu MP4 10 MB di utama → `klip[0]` `{ id, nama, folder: "", durasi: 12.3, ukuran, diubah, catatan: "" }` dan `url` cocok `/\/api\/berkas\/video\/v1\?exp=\d+&sig=[0-9a-f]{64}$/`; `klipGalat` `""`.
  - `"klip di atas 200 MB: tanpa tautan, dengan catatan"`: `ukuran: 250 * MB` → `url` `null`, `catatan` diawali `"Terlalu besar (250 MB)"`.
  - `"folder hanya berisi video: foto kosong, klip terisi"`: `daftarGambar` `[]`, `daftarVideo` satu klip → `foto` `[]`, `fotoGalat` tidak kosong, `klip.length` 1, `klipGalat` `""`.
  - `"tanpa video: klipGalat menjelaskan"` dengan teks persis di atas.
  - Kasus yang ada "tanpa link konten", "Drive kurang izin", "berkas tidak ditemukan" juga memeriksa `klip` `[]` dan `klipGalat` tidak kosong.
- [ ] **Step 2:** `npx vitest run tests/api/agen-program.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi (`MAKS_KLIP_DAFTAR = 30` di route); ubah tiga teks pemilik.
- [ ] **Step 4:** Tes yang sama → PASS.
- [ ] **Step 5:** Commit "Klip Link konten di detail program untuk agen".

### Task 5: Paket video mencatat foto dan klip

**Files:**
- Modify: `src/lib/konten/schema.ts`, `src/lib/konten/video.ts`, `src/components/tugas/PaketVideo.tsx`
- Test: `tests/lib/konten/video.test.ts`, `tests/lib/konten/schema.test.ts`, Create: `tests/components/paket-video.test.ts`

**Interfaces:**
- Produces: `export const skemaAsetVideo` di `schema.ts`: daftar teks seperti `skemaFotoDipakai` (tiap item trim, maks 200 karakter, `default([])`) tetapi `.max(20, "Foto dan klip dipakai maksimal 20 item")`. `parseDataVideo` memakai `skemaAsetVideo` untuk `fotoDipakai` (nama kunci tidak berubah). Label di `PaketVideo` menjadi "Foto dan klip asli dipakai".

- [ ] **Step 1: Tes gagal.**
  - `video.test.ts`: `"fotoDipakai video sampai 20 item"`: 20 item diterima; 21 → `"Foto dan klip dipakai maksimal 20 item"`.
  - `schema.test.ts`: konten gambar dengan 11 item tetap → `"Foto dipakai maksimal 10 item"`.
  - `paket-video.test.ts`: render `PaketVideo` dengan satu `VersiVideo` (`fotoDipakai: ["06. [Makkah]/a.mp4"]`) → HTML memuat `"Foto dan klip asli dipakai"` dan `"06. [Makkah]/a.mp4"`.
- [ ] **Step 2:** `npx vitest run tests/lib/konten tests/components/paket-video.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi.
- [ ] **Step 4:** Tes yang sama → PASS.
- [ ] **Step 5:** Commit "Paket video mencatat foto dan klip".

### Task 6: Skrip kit `lembar_klip.py` dan `potong_klip.sh`

**Files:**
- Create: `public/aset/video/skrip/lembar_klip.py`, `public/aset/video/skrip/potong_klip.sh`
- Modify: `public/aset/video/berkas.txt` (urut abjad di antara baris `skrip/`)
- Test: `tests/aset-video.test.ts`

**Interfaces (dipakai Task 7 dan Task 8, tulis persis):**
- `python3 lembar_klip.py <klip...> --keluar <folder> [--tiap 1] [--kolom 6] [--lebar 240]`
  - Per klip mencetak satu baris `<nama>: <durasi 1 desimal> dtk, <lebar>x<tinggi> <tegak|mendatar>, suara: <ya|tidak>`; lebar dan tinggi setelah rotasi (tag `rotate` atau display matrix dari ffprobe).
  - Menulis `<folder>/<nama tanpa ekstensi>.jpg`: frame setiap `tiap` detik mulai 0, tiap frame berlabel `<detik>s` (gaya label `lembar_foto.py`). Maks 60 frame per klip; bila lebih, `tiap` dinaikkan dan baris `catatan: tiap <n> dtk` dicetak.
  - Klip dengan isi identik (md5 berkas sama) dicetak `SAMA: <a> = <b>`.
  - Klip yang tidak terbaca ffprobe dicetak `MASALAH: <nama> tidak terbaca`; klip lain tetap diproses; kode keluar 1 bila ada `MASALAH`.
- `bash potong_klip.sh <klip-asli> <mulai-detik> <durasi-detik> <keluar.mp4> [fokus-x-persen]`
  - Keluaran 1080x1920, 30 fps, H.264 `libx264 -crf 18 -pix_fmt yuv420p`, tanpa trek suara, `+faststart`; skala menutup bidang (`force_original_aspect_ratio=increase`), lalu potong ke 1080x1920 dengan titik tengah horizontal `fokus-x-persen` (0–100, bawaan 50) dan tengah vertikal. Rotasi ponsel diikuti (autorotate ffmpeg).
  - Bila klip asli punya suara: juga `<keluar tanpa .mp4>.wav`, PCM 16-bit 48 kHz stereo untuk rentang yang sama; bila tidak: cetak `tanpa suara`.
  - `mulai + durasi` melebihi durasi klip lebih dari 0,05 detik, atau angka tidak sah: cetak `MASALAH: ...`, keluar 1, tanpa menulis berkas keluaran.
  - Menulis ke berkas sementara lalu `mv`, supaya kegagalan ffmpeg tidak meninggalkan berkas setengah jadi.

- [ ] **Step 1: Tes gagal** di `aset-video.test.ts`: `"skrip klip ada di kit"`: `berkas.txt` memuat `skrip/lembar_klip.py` dan `skrip/potong_klip.sh`; `potong_klip.sh` memuat `set -euo pipefail`, `1080:1920`, dan `-an`.
- [ ] **Step 2:** `npx vitest run tests/aset-video.test.ts` → FAIL.
- [ ] **Step 3:** Tulis kedua skrip (gaya dan ketergantungan seperti `lembar_foto.py` dan `lembar_cek.sh`: hanya pustaka standar Python, ffmpeg, ffprobe).
- [ ] **Step 4: Verifikasi manual** di `/tmp/claude-0/s/763209354607/scratchpad/klip-uji/` dengan klip buatan ffmpeg:
  - tegak `720x1280` 8 detik dengan suara sinus (`testsrc2` + `sine`), salinannya (nama lain, isi sama), mendatar `1280x720` 6 detik tanpa suara, dan tegak yang direkam mendatar dengan rotasi 90 (`-display_rotation 90` pada input atau `-metadata:s:v rotate=90`).
  - `lembar_klip.py` mencetak empat baris info (yang berotasi tertulis `tegak`), satu `SAMA`, dan empat lembar; **lihat** satu lembar.
  - `potong_klip.sh` pada tegak bersuara (2–5 dtk) → `ffprobe` 1080x1920, 30 fps, durasi 3,0 ±0,05, tanpa trek audio, dan WAV 48 kHz stereo ada; pada mendatar dengan fokus 30 → 1080x1920 dan `tanpa suara`; rentang 5–9 dtk pada klip 6 dtk → `MASALAH`, keluar 1, tanpa berkas keluaran.
- [ ] **Step 5:** `npx vitest run tests/aset-video.test.ts` → PASS. Commit "Skrip kit untuk melihat dan memotong klip".

### Task 7: Adegan klip di template, SOP kit, dan skill

**Files:**
- Modify: `public/aset/video/proyek/src/Iklan.tsx`, `public/aset/video/sop/visual.md`, `public/aset/video/sop/suara.md`, `public/aset/video/SOP.md`, `.claude/skills/video-iklan-donasi/SKILL.md`
- Test: `tests/aset-video.test.ts`

**Interfaces:**
- Consumes: skrip Task 6.
- Produces di `Iklan.tsx` (template contoh Tebar Qur'an tidak berubah dan tidak memakai klip):
  - `export const Klip: React.FC<{ src: string; dur: number; grade: Grade; dari?: number; ke?: number; asal?: string; masuk?: "gelap" | "putih" | "potong" }>` — seperti `Foto`, tetapi `<OffthreadVideo src={v2(src)} muted ... />` dari `remotion`, bawaan `dari = 1.0`, `ke = 1.04`; filter, tint, dan efek `masuk` sama dengan `Foto`.
  - `export const KlipVO` — pasangan `FotoVO` dengan props yang sama, memakai `Klip`.
  - Komentar kepala menyebut klip hasil `potong_klip.sh` di `public/v2/` (mis. `klip_tawaf.mp4`).
- SOP:
  - `sop/visual.md` bagian baru "Adegan klip": kapan memakai klip (rekaman asli lapangan lebih kuat dari foto stok untuk suasana dan kegiatan), potongan 2–4 detik, alur `lembar_klip.py` → pilih detik → `potong_klip.sh` → `<KlipVO>`, larangan klip berlogo atau berspanduk lembaga lain, klip `SAMA` dipakai sekali, klip goyang atau buram tidak dipakai.
  - `sop/suara.md`: baris tabel suara asli klip menyebut WAV dari `potong_klip.sh` diputar dengan `<Audio>` di `Sequence` adegan klip; bawaan tanpa suara asli.
  - `SOP.md`: langkah aset menyebut klip dan dua skrip.
  - `SKILL.md`: tabel skrip menambah `lembar_klip.py` dan `potong_klip.sh`; aturan klip menyebut `OffthreadVideo muted`.

- [ ] **Step 1: Tes gagal** di `aset-video.test.ts`: `"template punya adegan klip yang selalu tanpa suara"`: `Iklan.tsx` memuat `export const Klip`, `export const KlipVO`, `OffthreadVideo`, dan setiap tag `<OffthreadVideo` memuat `muted`; `sop/visual.md` memuat `potong_klip.sh`, `lembar_klip.py`, dan `KlipVO`.
- [ ] **Step 2:** `npx vitest run tests/aset-video.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi template dan SOP.
- [ ] **Step 4: Verifikasi render** di salinan kit yang sudah ber-`node_modules` (`/tmp/claude-0/s/763209354607/scratchpad/kit-unduh/proyek`): salin `Iklan.tsx` baru, `npx tsc --noEmit` bersih; lalu sementara ganti satu `FotoVO` dengan `KlipVO` memakai klip hasil Task 6 di `public/v2/`, `npx remotion still Iklan look/klip.png --frame=<frame di adegan itu> --browser-executable=/opt/pw-browsers/chromium --scale=0.25`, dan **lihat** gambarnya (klip tampil penuh, berwarna seperti adegan foto, teks narasi terbaca). Perubahan sementara itu tidak dibawa ke repo.
- [ ] **Step 5:** `npx vitest run tests/aset-video.test.ts` → PASS. Commit "Adegan klip di template video dan SOP".

### Task 8: Panduan agen memakai klip

**Files:**
- Modify: `src/lib/agen/panduan.ts`
- Test: `tests/lib/agen/panduan.test.ts`

**Interfaces:**
- Consumes: field `klip`/`klipGalat` (Task 4), skrip (Task 6), `KlipVO` (Task 7), batas 20 (Task 5).
- Isi yang ditambahkan (kalimat persis dalam tanda kutip dikunci tes):
  - "## Info program": daftar kunci respons menambah `klip` dan `klipGalat`; kalimat "`klip` berasal dari Link konten (Drive), termasuk subfolder langsungnya: video MP4 dan MOV, tiap item `{ id, nama, folder, url, durasi, ukuran, diubah, catatan }`." `url` adalah tautan aliran bertanda (minimal 1 jam), `null` bila klip di atas 200 MB (`catatan` menjelaskan); `durasi` detik atau `null`; "Klip dengan `ukuran` sama biasanya duplikat: pakai salah satu."
  - Storyboard video: sebelum menulis adegan, bila `klip` tidak kosong, unduh klip yang folder atau namanya cocok dengan brief (maks 6, `curl -sSfo`), unduh `lembar_klip.py` dari `/aset/video/skrip/lembar_klip.py`, jalankan, dan **lihat** lembarnya; adegan klip ditulis "klip: <folder> / <nama>, detik a–b" (2–4 detik). Bagian 3 storyboard menyebut "foto atau klip yang dipakai".
  - Konten video langkah 3: unduh klip yang disebut storyboard, potong dengan `bash ../skrip/potong_klip.sh <klip> <mulai> <durasi> public/v2/<nama>.mp4 [fokus-x]` sesuai detik storyboard, pakai `<KlipVO>`; suara asli hanya bila storyboard memintanya.
  - Langkah 9: "`fotoDipakai`: nama berkas foto dan klip asli yang dipakai (klip ditulis `<folder>/<nama>`), maks 20."
  - Pengingat wajib: "Klip asli lapangan diperlakukan seperti foto asli: tidak dipakai bila memperlihatkan logo, spanduk, atau kaos lembaga lain." Ucapan di klip yang suaranya dipakai dicek dengan `stt.py`.
  - Aturan foto stok: stok hanya bila `foto`, `fotoWeb`, dan `klip` tidak ada yang cocok.
- [ ] **Step 1: Tes gagal** `"klip Link konten: agen melihat, memotong, dan mencatat klip"` memeriksa: bagian Info program memuat `` `{ id, nama, folder, url, durasi, ukuran, diubah, catatan }` `` dan `"Klip dengan \`ukuran\` sama biasanya duplikat"`; PANDUAN memuat `lembar_klip.py`, `potong_klip.sh`, `KlipVO`, `"klip: <folder> / <nama>, detik a–b"`, `"maks 20"`, dan kalimat pengingat klip di atas.
- [ ] **Step 2:** `npx vitest run tests/lib/agen/panduan.test.ts` → FAIL.
- [ ] **Step 3:** Ubah panduan; pastikan contoh JSON dan tes panduan lain tetap hijau.
- [ ] **Step 4:** `npx vitest run`, `npx tsc --noEmit`, `npx eslint src tests` → bersih.
- [ ] **Step 5:** Commit "Panduan agen memakai klip Link konten".
