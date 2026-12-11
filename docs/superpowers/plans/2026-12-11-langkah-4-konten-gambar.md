# Langkah 4: Konten Gambar — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Tujuan:** Agen desainer membuat gambar iklan di Canva. Hasilnya disimpan di Google Drive pemilik dan tampil sebagai paket konten (gambar + teks iklan) untuk disetujui pemilik di Difund. Fakta program dibaca otomatis dari halaman amalsholeh.com/<slug>.

**Arsitektur:**
- Difund mendapat akses Google Drive milik pemilik dengan dua scope:
  - `drive.readonly`: membaca foto asli dari folder "Link konten" program;
  - `drive.file`: menulis logo dan hasil konten ke folder `Difund/` di Drive pemilik.
- Sesi agen hanya bisa menjangkau `indit.amalsholeh.com`, jadi semua berkas lewat Difund:
  - **Foto dan logo masuk ke Canva:** Difund membuat tautan bertanda berumur 1 jam (`/api/berkas/<id>?exp&sig`). Canva mengambilnya lewat `upload-asset-from-url`.
  - **Hasil Canva masuk ke Drive:** agen mengirim tautan ekspor Canva (`export-download.canva.com`, presigned, berlaku ±25 jam) ke Difund. Difund mengunduhnya, memeriksanya, menyimpannya ke Drive, dan mencatatnya di tab `Konten`.

**Teknologi:** Next.js 15.5 App Router, React 19, TypeScript strict, Tailwind v4, zod v4, googleapis (Drive v3, sudah terpasang), Vitest. Tidak ada dependensi npm baru.

**Spesifikasi:** `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md` (6.4, 6.7, 7, 8). Rencana ini menggantikan tiga bagiannya atas keputusan pemilik pada 11 Desember 2026. Task 8 menuliskan perubahan ini ke spesifikasi.

| Spesifikasi lama | Diganti dengan |
|---|---|
| Gambar disimpan di `/data/konten`, dan Difund tanpa scope Drive | Gambar disimpan di Google Drive pemilik |
| `catatan_agen` manual | Fakta program dibaca dari amalsholeh.com/<slug> |
| `folder_foto` | Kolom "Link konten" (`folder_konten_id`) |

**Hasil spike (sudah diperiksa controller, 11 Des 2026):**

| Yang diuji | Hasil |
|---|---|
| `export-design` Canva | Tautan ekspor berbentuk `https://export-download.canva.com/<…>.png?X-Amz-…&X-Amz-Expires=92372`. Saat diunduh dari luar Canva tanpa login: 200 `image/png`. |
| `upload-asset-from-url` Canva | Menerima URL HTTPS publik apa pun. Tautan bertanda Difund memenuhi syarat ini. |
| `https://www.amalsholeh.com/<slug>` | Dirender di server (HTML biasa). Berisi `og:title` ("Klik untuk donasi - <judul>"), `og:description`, "Dana tersedia Rp …", nama mitra di blok "Informasi Mitra", dan ringkasan "Tentang Program". |
| `https://www.amalsholeh.com/<slug>/story` | Cerita lengkap di bawah judul "Tentang Program …", sampai baris "Disclaimer". |

Halaman utama juga memuat bagian Fundraiser, Berita, dan Donatur. Bagian ini berisi nama orang dan doa donatur, jadi **tidak boleh** ikut terbaca.

## Global Constraints

- Semua teks antarmuka, pesan galat, dan panduan dalam bahasa Indonesia yang jelas.
- Rahasia hanya di env. Jangan pernah mencatat, mencetak, atau mengembalikan token atau tanda tangan selain di dalam tautan bertanda itu sendiri.
- Tidak ada data pribadi donatur, termasuk nama, doa, atau nominal per donatur, yang dibaca dari amalsholeh.com atau disimpan.
- **Scope Google**, persis:
  ```
  openid email profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file
  ```
- **Gambar konten:**
  - hanya PNG atau JPEG (diperiksa dari byte awal, bukan header HTTP);
  - maksimal 8 MB per gambar;
  - ukuran piksel harus persis `1080x1080` (feed) atau `1080x1920` (story/reels);
  - 1–4 gambar per pengiriman;
  - tautan unduhan hanya `https:` dengan hostname tepat `export-download.canva.com`, tanpa mengikuti redirect.
- **Logo:** PNG, JPEG, atau WebP, maksimal 2 MB.
- **Logo mitra opsional** (keputusan pemilik, 11 Des 2026):
  - Bila program punya logo mitra, desain memakai keduanya berdampingan: "amalsholeh × mitra".
  - Bila tidak ada, desain hanya memakai logo Amal Sholeh.
  - Logo Amal Sholeh disimpan di repo sebagai `public/aset/logo-amalsholeh.png` (829×211, PNG transparan, sudah ada di branch).
  - Logo ini disajikan publik di `<DIFUND_URL>/aset/logo-amalsholeh.png`, tanpa login, supaya Canva bisa mengambilnya.
- **Folder Drive milik Difund**, dibuat bila belum ada:
  - `Difund/Logo`
  - `Difund/Konten/<programId>/<tugasId>`
  - Nama berkas konten: `v<versi>-<ukuran>-<urutan>.<png|jpg>`, misalnya `v2-1080x1920-1.png`.
- **Tautan bertanda:**
  - bentuknya `<DIFUND_URL>/api/berkas/<fileId>?exp=<unix detik>&sig=<hex>`;
  - umurnya 3600 detik;
  - kunci HMAC-SHA256 adalah `HMAC-SHA256(Buffer.from(TOKEN_ENC_KEY,"hex"), "berkas-v1")`;
  - tanda tangannya adalah `HMAC(kunci, fileId + "." + exp)`;
  - dibandingkan dengan `timingSafeEqual`.
- **Env baru:** `DIFUND_URL`, opsional, default `https://indit.amalsholeh.com`, tanpa garis miring di akhir.
- **Slug program:** `metabaseProgramParam || id`, sama dengan `runPull.ts:72`. URL halaman program: `https://www.amalsholeh.com/<slug>`.
- Header permintaan keluar ke amalsholeh.com: `User-Agent: Difund/1.0`.
- **Kolom baru tab Program**, diletakkan setelah `aktif` (kolom I–M), urut:
  ```
  nama_mitra, logo_file_id, budget_iklan, tanggal_mulai_iklan, folder_konten_id
  ```
- Tab baru `Konten` di spreadsheet konfigurasi, dengan header persis:
  ```
  id, tugas_id, versi, ukuran, drive_file_id, nama_file, tautan_desain, foto_dipakai, teks_utama, judul, deskripsi, cta, dibuat
  ```
- Tidak ada yang mengubah Meta. Agen tetap tidak bisa menyetujui apa pun.

## Review Focus

1. **Baris Program lama (hanya kolom A–H).** Program tetap terbaca dengan nilai kosong atau `null` untuk kolom baru. `ensureTabs` melebarkan header ke `A1:M1` tanpa menyentuh baris data. Tes ada di Task 1.
2. **Pemilik belum login ulang, jadi token belum punya scope Drive.**
   - Panggilan Drive gagal dengan `IzinDriveKurang`, turunan `GoogleNotConnectedError`, sehingga banner "masuk lagi" muncul.
   - API detail program tetap 200 dengan `fotoGalat`.
   - Halaman Pengaturan dan Tugas tetap tampil.
   - Tes ada di Task 2 dan Task 5.
3. **amalsholeh.com bermasalah** (404, waktu habis, slug berubah). Detail program tetap 200 dengan `halaman: null` dan `halamanGalat` terisi. Tes ada di Task 4 dan Task 5.
4. **Tautan Canva bermasalah:** kedaluwarsa (403 dari S3), host lain, HTML bukan gambar, lebih dari 8 MB, atau ukuran piksel salah.
   - Hasilnya 400 dengan pesan jelas.
   - Tidak ada yang ditulis ke Drive atau Sheets; semua gambar diunduh dan diperiksa dulu.
   - Tes ada di Task 6.
5. **Tautan bertanda bermasalah:** diubah, kedaluwarsa, atau menunjuk berkas bukan gambar.
   - Tanda tangan salah atau kedaluwarsa: 403.
   - Berkas bukan gambar: 404.
   - Tanpa sesi login pun tidak bocor apa-apa.
   - Tes ada di Task 2.

---

### Task 1: Kolom program baru dan formulir Pengaturan ditata ulang

**Files:**
- Modify: `src/lib/config/types.ts`, `src/lib/config/repo.ts`, `src/lib/config/forms.ts`, `src/components/ProgramForm.tsx`
- Create: `src/lib/config/slug.ts`
- Modify: `src/lib/pull/runPull.ts:72` (pakai `slugProgram`)
- Test: `tests/lib/config/repo.test.ts`, `tests/lib/config/forms.test.ts`, plus berkas tes yang sudah ada untuk repo dan forms bila namanya berbeda

**Interfaces:**
- Produces:
  - `Program` mendapat field baru:
    ```ts
    namaMitra: string;
    logoFileId: string;
    budgetIklan: number | null;
    tanggalMulaiIklan: ISODate | "";
    folderKontenId: string;
    ```
  - `slugProgram(p: Pick<Program,"id"|"metabaseProgramParam">): string`
  - `urlHalamanProgram(p): string`, yang mengembalikan `https://www.amalsholeh.com/${slugProgram(p)}`
  - `extractDriveFolderId(raw: string): string | null`
  - `parseRupiah(raw: string): number | null | "salah"`
  - `ConfigRepo.getProgram(id: string): Promise<Program | null>`

- [ ] **Step 1: Tulis tes yang gagal**

`repo.test.ts`, memakai `fakeGateway` yang sudah ada:

- **`listPrograms membaca baris lama A–H dengan default kolom baru`.** Baris 8 kolom menghasilkan `namaMitra: ""`, `logoFileId: ""`, `budgetIklan: null`, `tanggalMulaiIklan: ""`, `folderKontenId: ""`.
- **`listPrograms membaca kolom I–M`.** Baris berisi `"Sedekah Rutin"`, `"1AbC"`, `"50000000"`, `"2026-11-01"`, `"1FoLdEr"` menghasilkan field yang sesuai, dengan `budgetIklan: 50000000`.
- **`upsertProgram menulis A–M`.** Rentang tulis yang diharapkan `Program!A${n}:M${n}`. Nilai `budgetIklan` `null` ditulis `""`.
- **`ensureTabs melebarkan header Program yang lama`.** Tab Program dengan header 8 kolom menghasilkan satu `writeRanges` ke `Program!A1:M1` berisi header lengkap. Baris data tidak berubah.
- **`getProgram mengembalikan null untuk ID tak dikenal`.**

`forms.test.ts`:

- **`parseProgramForm menerima field baru`:**
  - `nama_mitra` `"Sedekah Rutin"`;
  - `budget_iklan` `"Rp 50.000.000"` menjadi `50000000`;
  - `tanggal_mulai_iklan` `"2026-11-01"`;
  - `link_konten` `"https://drive.google.com/drive/folders/1AbC_d-9?usp=sharing"` menjadi `folderKontenId` `"1AbC_d-9"`.
- **`field baru boleh kosong`.** Hasilnya `budgetIklan` `null`, `tanggalMulaiIklan` `""`, `folderKontenId` `""`.
- **`budget bukan angka ditolak`.** `"lima juta"` menghasilkan galat `"Budget iklan harus berupa angka rupiah"`.
- **`tanggal salah ditolak`.** `"2026-13-40"` menghasilkan galat `"Tanggal mulai iklan tidak valid"`.
- **`link konten salah ditolak`.** `"https://example.com/x"` menghasilkan galat `"Link konten tidak dikenali. Tempel tautan folder Google Drive"`.
- **`logoFileId tidak diambil dari formulir`.** Field ini hanya diubah oleh Task 3. Formulir menyalin nilai `logo_file_id` dari input tersembunyi apa adanya.
- **`slugProgram`.** Menghasilkan `metabaseProgramParam` bila terisi, dan `id` bila kosong.

- [ ] **Step 2: Jalankan dan pastikan gagal**

Perintah: `npx vitest run tests/lib/config`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasi**

`repo.ts`:
- Ubah `HEADER` menjadi 13 kolom, dan rentang baca/tulis menjadi `A2:M` dan `A${n}:M${n}`.
- Di `ensureTabs`, untuk tab yang sudah ada: baca `<Tab>!1:1`. Bila panjangnya kurang dari header, tulis header lengkap ke `A1:<huruf>1`. Logika ini berlaku umum untuk semua `HEADERS`.

`forms.ts`:
- `extractDriveFolderId` menerima `/folders/<id>`, `?id=<id>`, atau ID polos `^[A-Za-z0-9_-]{10,}$`.
- `parseRupiah` membuang `Rp`, spasi, dan titik. Hasilnya `null` bila kosong, dan `"salah"` bila sisanya bukan digit.

`ProgramForm.tsx`, urutan field yang ditampilkan:

| Field | Label dan keterangan |
|---|---|
| ID program | readOnly saat mengubah |
| Nama program | |
| Nama mitra | |
| Slug program | Input `metabase_program_param`. Bantuan: "Bagian akhir alamat amalsholeh.com/<slug>. Kosongkan bila sama dengan ID program. Dipakai juga untuk Metabase dan untuk membaca info program." |
| Budget iklan (Rp, total program) | |
| Tanggal mulai iklan | `type="date"` |
| Link konten | Bantuan: "Tautan folder Google Drive berisi foto asli dan konten program." |
| Spreadsheet laporan | Ganti label dari "Spreadsheet program" |
| ID akun iklan Meta | |
| ID question Metabase | |
| Tipe aksi hasil Meta | |
| Aktif | |

Kampanye Meta tetap memakai `KampanyeForm` yang terpisah dan posisinya tidak berubah. Logo ditambahkan di Task 3. Tambahkan `<input type="hidden" name="logo_file_id">` berisi nilai yang ada.

`runPull.ts:72`: pakai `slugProgram(program)`.

- [ ] **Step 4: Jalankan tes, `npx tsc --noEmit`, dan `npm run lint`**

Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(pengaturan): kolom mitra, budget, tanggal mulai, link konten di program"
```

---

### Task 2: Gateway Google Drive, scope, dan tautan bertanda

**Files:**
- Modify: `src/auth.config.ts`, `tests/auth.config.test.ts`, `src/lib/env.ts` (tambah `DIFUND_URL`), `src/middleware.ts` (kecualikan `api/berkas` dan `aset`)
- Create:
  - `src/lib/drive/gateway.ts`
  - `src/lib/drive/fakeGateway.ts`
  - `src/lib/drive/folder.ts`
  - `src/lib/drive/tautan.ts`
  - `src/lib/drive/gambar.ts`
  - `src/app/api/berkas/[fileId]/route.ts`
- Test:
  - `tests/lib/drive/tautan.test.ts`
  - `tests/lib/drive/gambar.test.ts`
  - `tests/lib/drive/folder.test.ts`
  - `tests/lib/drive/gateway.test.ts` (pemetaan galat)
  - `tests/api/berkas.test.ts` (ikuti pola tes rute di `tests/api/`)

**Interfaces:**
- Produces:

  ```ts
  export type BerkasDrive = { id: string; nama: string; mimeType: string; ukuran: number; diubah: string };
  export interface DriveGateway {
    cariAtauBuatFolder(nama: string, indukId: string /* "root" untuk akar */): Promise<string>;
    unggah(b: { nama: string; mimeType: string; data: Buffer; indukId: string }): Promise<{ id: string }>;
    unduh(fileId: string): Promise<{ data: Buffer; mimeType: string; nama: string }>;
    /** Hanya mimeType image/*, bukan yang di tempat sampah, terbaru dulu. */
    daftarGambar(folderId: string, maks: number): Promise<BerkasDrive[]>;
  }
  export function createGoogleDriveGateway(): Promise<DriveGateway>;
  export class IzinDriveKurang extends GoogleNotConnectedError {}
  // folder.ts
  export function folderDifund(gw: DriveGateway, jalur: string[]): Promise<string>; // jalur di bawah "Difund"
  // tautan.ts
  export function buatTautanBerkas(fileId: string, now?: number): string;
  export function periksaTanda(fileId: string, exp: string, sig: string, now?: number): boolean;
  // gambar.ts
  export type JenisGambar = "image/png" | "image/jpeg" | "image/webp";
  export function jenisGambar(buf: Buffer): JenisGambar | null;
  export function ukuranGambar(buf: Buffer): { lebar: number; tinggi: number } | null; // PNG (IHDR) dan JPEG (SOF0–SOF15 kecuali C4/C8/CC)
  ```

- [ ] **Step 1: Tulis tes yang gagal**

`auth.config.test.ts`: scope sama persis dengan Global Constraints.

`tautan.test.ts`:
- `buatTautanBerkas("abc", 1_000_000_000_000)` diawali `"https://indit.amalsholeh.com/api/berkas/abc?exp=1000003600&sig="`.
- `periksaTanda` bernilai `true` untuk tanda yang dibuat.
- `periksaTanda` bernilai `false` untuk:
  - `sig` yang diubah satu karakter;
  - `fileId` lain;
  - `now` lewat `exp`;
  - `exp` bukan angka;
  - `sig` yang panjangnya beda (tanpa melempar galat).

`gambar.test.ts`, memakai buffer buatan tangan di tes (PNG 1080×1080 cukup sampai IHDR; JPEG minimal dengan SOI + APP0 + SOF0 1080×1920):
- `jenisGambar` mengenali PNG, JPEG, dan WebP (`RIFF....WEBP`).
- `jenisGambar` menghasilkan `null` untuk `"<!DOCTYPE html>"`.
- `ukuranGambar` membaca `{lebar:1080,tinggi:1080}` dan `{lebar:1080,tinggi:1920}`.
- `ukuranGambar` menghasilkan `null` untuk buffer terpotong.

`folder.test.ts`, dengan `fakeGateway`:
- `folderDifund(gw, ["Konten","p1","t1"])` memanggil `cariAtauBuatFolder` berurutan `Difund@root`, `Konten@<id Difund>`, `p1`, lalu `t1`.
- Panggilan kedua dengan jalur yang sama tidak memanggil gateway lagi (cache per proses, `Map` di modul, dengan `resetFolderCacheForTests()`).

`gateway.test.ts`: fungsi pemetaan galat yang diekspor (`petakanGalatDrive(err)`) mengubah:
- galat 403 dengan `reason` `insufficientPermissions` atau `ACCESS_TOKEN_SCOPE_INSUFFICIENT` menjadi `IzinDriveKurang`, dengan pesan `"Difund belum punya izin Google Drive. Keluar, lalu masuk lagi dengan Google untuk memberi izin."`;
- galat 404 menjadi `Error("Berkas Google Drive tidak ditemukan atau tidak bisa diakses")`.

`berkas.test.ts`, dengan gateway Drive palsu yang disuntik lewat titik suntik modul (ikuti pola rute agen yang sudah dites):
- Tanda sah dan PNG: 200, `Content-Type: image/png`, `Cache-Control: private, max-age=300`.
- Tanda salah: 403 `{ error: "Tautan tidak sah atau sudah kedaluwarsa" }`.
- Berkas `application/pdf`: 404.

- [ ] **Step 2: Jalankan dan pastikan gagal**

Perintah: `npx vitest run tests/lib/drive tests/auth.config.test.ts tests/api/berkas.test.ts`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasi**

- Gateway memakai `google.drive({ version: "v3", auth })` dengan `getGoogleAuth()` dan `withGoogleErrors`, lalu `petakanGalatDrive`.
  - `cariAtauBuatFolder` mencari dengan `q: "name = '<nama di-escape>' and '<induk>' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false"`, `spaces: "drive"`. Folder baru dibuat bila tidak ada.
  - `unduh` memakai `files.get` dengan `fields: "name,mimeType"` lalu `alt: "media"` dengan `responseType: "arraybuffer"`.
  - `daftarGambar` memakai `q: "'<folder>' in parents and mimeType contains 'image/' and trashed = false"`, `orderBy: "modifiedTime desc"`, dan `pageSize: maks`.
- Rute `/api/berkas/[fileId]`:
  - `runtime = "nodejs"`, `dynamic = "force-dynamic"`.
  - Tanpa sesi: tanda tangan adalah satu-satunya otorisasi.
  - Hanya sajikan `mimeType` `image/png`, `image/jpeg`, atau `image/webp`.
- Middleware: tambahkan `api/berkas` dan `aset` ke daftar pengecualian. Tambahkan tes matcher bila pola tesnya sudah ada; bila belum, cukup periksa dengan `npm run build` lalu `curl` ke `/aset/logo-amalsholeh.png` tanpa sesi, yang harus 200.

- [ ] **Step 4: Tes, tsc, dan lint**

Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(drive): gateway Google Drive, tautan berkas bertanda, scope Drive"
```

---

### Task 3: Unggah logo di Pengaturan

**Files:**
- Modify: `src/app/(admin)/pengaturan/actions.ts`, `src/app/(admin)/pengaturan/page.tsx`
- Create: `src/components/LogoForm.tsx`
- Test: `tests/app/pengaturan-actions.test.ts`

**Interfaces:**
- Consumes:
  - `DriveGateway`, `folderDifund`, `jenisGambar`, `buatTautanBerkas` (Task 2)
  - `ConfigRepo.getProgram` dan `upsertProgram` (Task 1)
- Produces:
  - `unggahLogo(fd: FormData): Promise<ActionResult>`, dengan field `programId` dan `logo: File`
  - Halaman Pengaturan memberi `LogoForm` prop `{ programId: string; logoUrl: string | null }`

- [ ] **Step 1: Tulis tes yang gagal**

Ikuti pola tiruan di `pengaturan-actions.test.ts`; tiru juga `createGoogleDriveGateway`.
- **Bukan pemilik:** `{ok:false,error:"Belum login"}`.
- **Program tak dikenal:** `"Program tidak ditemukan"`.
- **Berkas teks:** `"Logo harus PNG, JPEG, atau WebP"`.
- **Berkas lebih dari 2 MB:** `"Logo maksimal 2 MB"`.
- **PNG sah:**
  - `unggah` dipanggil dengan `nama` `"<programId>-logo.png"` dan `indukId` dari folder `Difund/Logo`;
  - `upsertProgram` dipanggil dengan `logoFileId` baru dan field lain tidak berubah;
  - hasilnya `{ok:true}`.
- **`IzinDriveKurang` dilempar:** `{ok:false, error:<pesan IzinDriveKurang>}`.

- [ ] **Step 2: Jalankan dan pastikan gagal**

- [ ] **Step 3: Implementasi**

Action:
- `owned()`, lalu ambil `File` dari `fd.get("logo")`.
- Ukuran dicek sebelum dibaca. Jenis dicek dengan `jenisGambar` (ekstensi `png`, `jpg`, atau `webp`).
- Unggah, lalu `upsertProgram({...program, logoFileId})` dan `revalidatePath("/pengaturan")`.

`LogoForm` (client):
- Tampilkan pratinjau `<img>` 64×64 bila `logoUrl` ada, `<input type="file" accept="image/png,image/jpeg,image/webp">`, dan tombol "Unggah logo".
- Pesan status memakai pola `ProgramForm`.

Halaman Pengaturan:
- Untuk tiap program yang diedit, tampilkan `LogoForm` di bawah field Nama mitra (di luar `<form>` program, di kartu yang sama).
- `logoUrl` dibuat di server dengan `buatTautanBerkas`.
- Program baru (belum tersimpan) tidak menampilkan `LogoForm`.

- [ ] **Step 4: Tes, tsc, dan lint**

Lalu periksa tampilan lewat harness `/minta/...` sementara (hapus sebelum commit), atau tangkapan layar `npm run dev` dengan data tiruan.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(pengaturan): unggah logo program ke Google Drive"
```

---

### Task 4: Pembaca halaman program amalsholeh.com

**Files:**
- Create: `src/lib/program/halaman.ts`
- Test: `tests/lib/program/halaman.test.ts`

**Interfaces:**
- Produces:

  ```ts
  export type HalamanProgram = {
    url: string; judul: string; tagline: string; danaTersedia: string; mitra: string; cerita: string; diambil: string;
  };
  export function uraiHalaman(htmlUtama: string, htmlCerita: string | null, url: string): Omit<HalamanProgram, "diambil">;
  export function bacaHalamanProgram(
    slug: string,
    opts?: { fetchImpl?: typeof fetch; now?: () => number },
  ): Promise<{ halaman: HalamanProgram | null; galat: string }>;
  export function resetHalamanCacheForTests(): void;
  ```

- [ ] **Step 1: Tulis tes yang gagal**

Fixture HTML sintetis ditulis di dalam tes, meniru struktur yang dicatat di "Hasil spike":
- `og:title` `"Klik untuk donasi - Sedekah Rutin Setiap Subuh"`;
- `og:description` dengan `&amp;`;
- blok `Dana tersedia … Rp 245.359.524`;
- `<h3>Informasi Mitra</h3> … <h3 …>Sedekah Rutin</h3>`;
- blok Fundraiser berisi `"Ultraman Merah"`;
- blok Donatur berisi `"Hamba Allah"` dan sebuah doa.

Fixture cerita berisi `"Tentang Program Sedekah Rutin Setiap Subuh"`, dua `<p>`, lalu `"Disclaimer : Informasi…"`.

Tes `uraiHalaman`:
- Menghasilkan `judul` `"Sedekah Rutin Setiap Subuh"`, `tagline` dengan `&` sudah didekode, `danaTersedia` `"Rp 245.359.524"`, dan `mitra` `"Sedekah Rutin"`.
- `cerita` memuat kedua paragraf, dipisah `\n`, dan tidak memuat `"Disclaimer"`.
- **`tidak memuat data donatur/fundraiser`.** `JSON.stringify(hasil)` tidak memuat `"Hamba Allah"`, `"Ultraman"`, maupun teks doa.
- **`htmlCerita null`.** `cerita` diambil dari blok "Tentang Program" di halaman utama.
- `cerita` dipotong 6000 karakter.

Tes `bacaHalamanProgram`, dengan `fetchImpl` tiruan:
- Mengambil `https://www.amalsholeh.com/<slug>` dan `/<slug>/story` dengan header `User-Agent: Difund/1.0`.
- **Hasil disimpan sementara:** panggilan kedua dalam 6 jam tidak memanggil fetch.
- **404 halaman utama:** `{halaman:null, galat:"Halaman program tidak ditemukan di amalsholeh.com (404). Periksa slug program di Pengaturan."}`.
- **Galat jaringan:** `galat` `"Halaman program tidak bisa dibaca: <pesan>"`. Kegagalan disimpan 10 menit.
- **`/story` 404:** tetap berhasil, dengan cerita dari halaman utama.
- **Slug `"../x"`:** galat `"Slug program tidak valid"` tanpa fetch. Pola slug yang sah: `^[A-Za-z0-9-]+$`.

- [ ] **Step 2: Jalankan dan pastikan gagal**

- [ ] **Step 3: Implementasi dengan regex dan pengupas tag**

- Tanpa dependensi baru. Teks diambil hanya dari blok yang disebut; blok lain tidak pernah dikupas.
- Waktu habis 10 detik per permintaan (`AbortSignal.timeout(10_000)`).

- [ ] **Step 4: Tes, tsc, dan lint**

Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(program): baca fakta program dari halaman amalsholeh.com"
```

---

### Task 5: Budget terpakai dan API agen program

**Files:**
- Create: `src/lib/program/budget.ts`, `src/app/api/agen/program/[id]/route.ts`
- Modify: `src/app/api/agen/program/route.ts`
- Test: `tests/lib/program/budget.test.ts`, `tests/api/agen-program.test.ts` (perluas tes yang ada bila sudah ada)

**Interfaces:**
- Consumes:
  - `readMonth` dan `monthTabs` (`src/lib/report/readMonth.ts`)
  - Task 1, Task 2 (`daftarGambar`, `buatTautanBerkas`), Task 4
- Produces:

  ```ts
  export type Budget = { total: number; terpakai: number; sisa: number; sejak: ISODate; sampai: ISODate | null };
  export function hitungBudget(total: number | null, mulai: ISODate | "", hari: { date: ISODate; biaya: number }[]): Budget | null;
  export function bacaBiayaSejak(gw: SheetsGateway, spreadsheetId: string, mulai: ISODate): Promise<{ date: ISODate; biaya: number }[]>;
  ```

  - `GET /api/agen/program`: tiap item ditambah `namaMitra`, `slug`, `urlHalaman`, `budgetIklan`, `tanggalMulaiIklan`, `adaLogo`, dan `adaLinkKonten`.
  - `GET /api/agen/program/<id>` membalas:
    ```
    { program: {…item daftar, kampanye}, budget: Budget|null,
      logo: { amalsholeh: string; mitra: string | null },
      halaman: HalamanProgram|null, halamanGalat: string,
      foto: [{ id, nama, url, diubah }], fotoGalat: string }
    ```

- [ ] **Step 1: Tulis tes yang gagal**

`hitungBudget`:
- Hasilnya `null` bila `total` `null` atau `mulai` `""`.
- Hari sebelum `mulai` diabaikan.
- `terpakai` dibulatkan ke rupiah utuh.
- `sisa` boleh negatif (lewat budget) dan tidak dijepit.
- `sampai` adalah tanggal terakhir dengan `biaya > 0`, atau `null`.

`bacaBiayaSejak`: hanya membaca tab bulan yang bulannya ≥ bulan `mulai`. Tes ini memakai `fakeGateway` dengan tiga tab bulan.

Rute detail, dengan repo, Drive, dan `bacaHalamanProgram` tiruan:
- Tanpa token: 401, mengikuti `agentGuard`.
- Program tak dikenal: 404 `"Program tidak ditemukan"`.
- Lengkap: 200. `foto[0].url` diawali `https://indit.amalsholeh.com/api/berkas/`.
- Drive melempar `IzinDriveKurang`: tetap 200, `foto: []`, `fotoGalat` berisi pesannya, dan `logo.mitra` `null`.
- `logo.amalsholeh` selalu `"https://indit.amalsholeh.com/aset/logo-amalsholeh.png"`. `logo.mitra` berisi tautan bertanda bila `logoFileId` terisi, dan `null` bila kosong.
- Program tanpa Link konten: `foto: []`, `fotoGalat: "Link konten belum diisi di Pengaturan"`.
- Halaman gagal: `halaman: null`, `halamanGalat` terisi.

Foto dibatasi 60, dari `daftarGambar(folderKontenId, 60)`.

- [ ] **Step 2: Jalankan dan pastikan gagal**

- [ ] **Step 3: Implementasi**

- Bagian budget, logo, halaman, dan foto masing-masing dibungkus `try`, sehingga kegagalan satu bagian tidak menggagalkan respons.
- Budget gagal dibaca: `budget: null` ditambah `budgetGalat`.
- Jalankan paralel dengan `Promise.all`.

- [ ] **Step 4: Tes, tsc, dan lint**

Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(api-agen): detail program dengan budget, logo, halaman, dan foto asli"
```

---

### Task 6: Penyimpanan konten dari Canva ke Drive

**Files:**
- Create:
  - `src/lib/konten/types.ts`
  - `src/lib/konten/repo.ts`
  - `src/lib/konten/schema.ts`
  - `src/lib/konten/unduh.ts`
  - `src/lib/konten/simpan.ts`
  - `src/app/api/agen/tugas/[id]/konten/route.ts`
- Modify:
  - `src/lib/tugas/createRepo.ts` (tambah `konten: KontenRepo`)
  - `src/lib/tugas/alur.ts`: `Repos` ditambah `konten`, dan `ubahTugasAgen` mendapat aturan pengajuan
- Test:
  - `tests/lib/konten/repo.test.ts`
  - `tests/lib/konten/schema.test.ts`
  - `tests/lib/konten/unduh.test.ts`
  - `tests/lib/konten/simpan.test.ts`
  - `tests/lib/tugas/alur.test.ts` (perluas)
  - `tests/api/agen-konten.test.ts`

**Interfaces:**
- Produces:

  ```ts
  export const UKURAN_KONTEN = ["1080x1080", "1080x1920"] as const;
  export type UkuranKonten = (typeof UKURAN_KONTEN)[number];
  export type Konten = {
    id: string; tugasId: string; versi: number; ukuran: UkuranKonten; driveFileId: string; namaFile: string;
    tautanDesain: string; fotoDipakai: string[]; teksUtama: string; judul: string; deskripsi: string; cta: string; dibuat: string;
  };
  export class KontenRepo { list(f: { tugasId: string }): Promise<Konten[]>; appendMany(k: Konten[]): Promise<void>; }
  export function parseKontenAgen(raw: unknown): { ok: true; data: KontenAgenInput } | { ok: false; error: string };
  export function unduhEkspor(url: string, ukuran: UkuranKonten, fetchImpl?: typeof fetch): Promise<{ data: Buffer; ext: "png" | "jpg"; mimeType: string }>;
  export class KontenDitolak extends Error {} // → 400
  export function simpanKonten(d: { repos: Repos; drive: DriveGateway; fetchImpl?: typeof fetch }, tugasId: string, input: KontenAgenInput): Promise<{ versi: number; konten: Konten[] } | null>; // null → 404
  ```

- **`KontenAgenInput`:**

  ```
  { gambar: [{ urlEkspor, ukuran, tautanDesain }] (1–4),
    teks: { utama, judul, deskripsi, cta },
    fotoDipakai: string[] }
  ```

  | Field | Aturan |
  |---|---|
  | `teks.utama` | wajib, ≤ 2000 |
  | `teks.judul` | wajib, ≤ 255 |
  | `teks.deskripsi` | opsional, ≤ 255 |
  | `teks.cta` | wajib, ≤ 40 |
  | `tautanDesain` | opsional, `""` atau URL `https://www.canva.com/…` |
  | `fotoDipakai` | ≤ 10 item, tiap item ≤ 200 karakter, default `[]` |

  Seluruh teks dijaga `memuatDataPribadi`, dengan pesan `"Isi tidak boleh memuat email atau nomor telepon"`.

- **Id konten:** `knt_` diikuti 8 karakter acak, mengikuti gaya id di `tugas/repo.ts`.
- **`foto_dipakai`** disimpan dengan pemisah `\n`.

- [ ] **Step 1: Tulis tes yang gagal**

`unduh.test.ts`, dengan `fetchImpl` tiruan:

| Kasus | Hasil yang diharapkan |
|---|---|
| Host `example.com` atau protokol `http:` | `KontenDitolak("Hanya tautan ekspor Canva (export-download.canva.com) yang diterima")` tanpa fetch |
| Fetch dipanggil | Memakai `redirect: "manual"` |
| Status 3xx atau 403 | `"Tautan ekspor Canva tidak bisa diunduh (403). Ekspor ulang desainnya lalu kirim tautan baru."` |
| `content-length` 9 MB, atau aliran byte melewati 8 MB | `"Gambar lebih dari 8 MB"` |
| Isi HTML | `"Berkas dari Canva bukan PNG atau JPEG"` |
| PNG 1080×1350 untuk ukuran `1080x1080` | `"Ukuran gambar 1080×1350 tidak sesuai 1080x1080"` |
| PNG 1080×1080 yang sah | `{ext:"png", mimeType:"image/png"}` |

`simpan.test.ts`, dengan repo palsu, Drive palsu, dan fetch tiruan:

| Kasus | Hasil yang diharapkan |
|---|---|
| Tugas tak ada | `null` |
| Jenis `copy` | `AlurTidakBoleh("Hanya tugas konten gambar yang bisa menerima gambar")` |
| Status `menunggu persetujuan` | `AlurTidakBoleh` (pesan sama dengan `ubahTugasAgen`) |
| Gambar kedua gagal diunduh | Tidak ada `unggah` dan tidak ada `appendMany` |
| Dua gambar sah, belum ada versi | `versi` 1. Berkas `v1-1080x1080-1.png` dan `v1-1080x1920-2.png` masuk ke folder `Difund/Konten/<programId>/<tugasId>`. Dua baris disimpan dengan teks yang sama. |
| Sudah ada versi 2 | Pengiriman berikutnya mendapat versi 3 |

`alur.test.ts`, tambahan:
- Tugas `konten gambar` tanpa konten yang di-PATCH ke status `menunggu persetujuan` ditolak dengan `AlurTidakBoleh("Unggah konten dulu lewat POST /api/agen/tugas/<id>/konten sebelum mengajukan persetujuan")`.
- Tugas yang ada konten dengan `dibuat` setelah riwayat terakhir `ke: "revisi"` diizinkan.
- Tugas yang hanya punya konten lebih lama dari revisi terakhir ditolak dengan pesan yang sama.
- Jenis tugas lain tidak terpengaruh.

`agen-konten.test.ts`:
- `POST` tanpa token: 401.
- Body tidak sah: 400.
- `KontenDitolak`: 400.
- `AlurTidakBoleh`: 409.
- Berhasil: 201 `{versi, konten}`.
- `GET` membalas `{ konten: [...] }`, setiap item ditambah `url` bertanda, terbaru dulu.

`repo.test.ts`: tab `Konten` dibuat dengan header persis Global Constraints saat penulisan pertama (pola `TabStore`). `list` memfilter `tugasId`.

- [ ] **Step 2: Jalankan dan pastikan gagal**

- [ ] **Step 3: Implementasi**

- Ikuti pola `TabStore` di `tugas/repo.ts`.
- Urutan kerja `simpanKonten`:
  1. validasi tugas;
  2. unduh dan periksa semua gambar;
  3. buat folder;
  4. unggah berurutan;
  5. `appendMany`.
- Rute memakai `bacaBodyJson`, lalu `parseKontenAgen` dan `simpanKonten`.

- [ ] **Step 4: Tes, tsc, dan lint**

Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(konten): simpan ekspor Canva ke Drive sebagai konten berversi"
```

---

### Task 7: Paket konten di kartu persetujuan

**Files:**
- Create: `src/components/tugas/PaketKonten.tsx`, `src/lib/konten/paket.ts`
- Modify: `src/components/tugas/TugasView.tsx` (`TugasDetailView`), `src/app/(admin)/tugas/[id]/page.tsx`
- Test: `tests/lib/konten/paket.test.ts`

**Interfaces:**
- Consumes: `KontenRepo` (Task 6), `buatTautanBerkas` (Task 2)
- Produces:

  ```ts
  export type GambarPaket = Konten & { url: string };
  export type VersiPaket = { versi: number; dibuat: string; gambar: GambarPaket[]; teks: { utama: string; judul: string; deskripsi: string; cta: string }; fotoDipakai: string[]; tautanDesain: string[] };
  export function susunPaket(konten: Konten[], tautan: (fileId: string) => string): VersiPaket[]; // terbaru dulu; gambar urut menurut nama_file
  ```

  `PaketKonten` menerima prop `{ versi: VersiPaket[]; brief: { judul: string; isi: string } | null }`.

- [ ] **Step 1: Tulis tes yang gagal**

`susunPaket`:
- Mengelompokkan per `versi`, terbaru dulu.
- Teks dan `fotoDipakai` diambil dari baris pertama versi itu.
- `tautanDesain` unik dan tidak kosong.
- `url` berasal dari fungsi `tautan`.
- Daftar kosong menghasilkan `[]`.

- [ ] **Step 2: Jalankan dan pastikan gagal**

- [ ] **Step 3: Implementasi**

`PaketKonten`, untuk tugas berjenis `konten gambar`, ditampilkan di atas formulir persetujuan:
- **Versi terbaru:**
  - judul "Paket konten · versi N";
  - gambar dalam grid; feed lebar penuh kolom, story dibatasi tinggi 480px dengan `object-contain`;
  - alt "Konten <ukuran> versi N";
  - label ukuran;
  - tautan "Buka di Canva" dan "Buka di Drive" (`https://drive.google.com/file/d/<id>/view`);
  - daftar teks iklan: Teks utama (`whitespace-pre-line`), Judul, Deskripsi, CTA;
  - "Foto asli dipakai": daftar nama berkas, atau "Tidak ada (desain tipografi/ilustrasi)".
- **Brief asal:** judul dan isi tugas induk bila `indukId` terisi, di dalam `<details>`.
- **Versi sebelumnya:** satu `<details>` per versi, dengan isi yang sama.
- **Belum ada konten:** "Belum ada konten yang diunggah."
- Halaman `/tugas/[id]` memuat konten dan induk hanya untuk jenis `konten gambar`. Bila konten gagal dimuat, tampilkan `ErrorBox`; halaman tetap tampil.

- [ ] **Step 4: Tes, tsc, lint, dan periksa tampilan**

Periksa tampilan lewat harness `/minta/...` sementara dengan data tiruan: tangkapan layar 1280px dan 390px. Hapus harness sebelum commit.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(tugas): paket konten dengan versi di kartu persetujuan"
```

---

### Task 8: Panduan agen, spesifikasi, dan langkah pemilik

**Files:**
- Modify:
  - `src/lib/agen/panduan.ts` (sumber teks `GET /api/agen/panduan`)
  - `docs/panduan-agen.md` bila ada salinannya
  - `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md` (6.4, 6.7, 7)
- Create: `docs/langkah-4-pemilik.md`
- Test: `tests/lib/agen/panduan.test.ts` (perluas atau buat)

- [ ] **Step 1: Tulis tes yang gagal**

`PANDUAN` memuat:
- `GET /api/agen/program/<id>`;
- `POST /api/agen/tugas/<id>/konten`;
- `upload-asset-from-url`;
- `export-design`;
- `1080x1080` dan `1080x1920`;
- kalimat aturan foto: "Gambar orang, kegiatan, atau penerima manfaat harus foto asli dari Link konten";
- larangan mengarang: "Fakta program hanya dari `halaman` di detail program";
- aturan logo: "amalsholeh × mitra" dan `logo.amalsholeh`.

- [ ] **Step 2: Jalankan dan pastikan gagal**

- [ ] **Step 3: Tulis panduan**

Bagian baru di panduan:

**"Info program"**
- Panggil `GET /api/agen/program/<id>` sebelum menulis brief, copy, atau desain.
- Fakta (judul, tagline, cerita, mitra, dana tersedia) hanya dari `halaman`.
- Bila `halaman` `null`, tulis catatan di hasil dan jangan mengarang.
- `budget` dipakai untuk konteks strategi.

**"Mengerjakan konten gambar"**
1. PATCH status `dikerjakan`.
2. Baca brief induk dan detail program.
3. Pilih foto dari `foto` sesuai brief.
4. Unggah foto dan logo ke Canva dengan `upload-asset-from-url` memakai `url` dari Difund.
   - **Logo:** bila `logo.mitra` ada, pasang logo Amal Sholeh dan logo mitra berdampingan ("amalsholeh × mitra"). Bila `logo.mitra` `null`, pasang logo Amal Sholeh saja (`logo.amalsholeh`).
   - Jangan membuat atau menggambar ulang logo. URL berlaku 1 jam, jadi ambil ulang detail program bila kedaluwarsa.
5. Buat desain 1080×1080 dan 1080×1920 (brand kit atau template organisasi bila ada).
6. `export-design` ke PNG.
7. POST konten dengan `urlEkspor` dari hasil ekspor, `tautanDesain` (edit URL Canva), teks iklan, dan `fotoDipakai` (nama berkas).
8. PATCH `hasil` dengan ringkasan, lalu PATCH status `menunggu persetujuan`.

Untuk revisi: baca `catatanPemilik`, perbaiki desain, ekspor dan POST lagi (versi baru), lalu ajukan lagi.

**Aturan foto:** gambar AI hanya untuk ilustrasi, latar, atau elemen grafis.

**Galat:**
- Bila `foto` kosong atau ada `fotoGalat`: buat desain tipografi/ilustrasi saja dan tulis alasannya di `hasil`.
- 400 dari POST konten: baca pesannya, ekspor ulang bila tautannya kedaluwarsa, lalu kirim sekali lagi.

**Bagian "copy":** fakta hanya dari `halaman`.

**Perubahan spesifikasi:**
- 6.4: simpan di Drive dengan tautan bertanda; aturan foto dan ukuran tetap.
- 6.7: diganti dengan pembaca halaman amalsholeh.com.
- 7: env `DIFUND_URL`, kolom I–M, tab `Konten`, scope Drive.
- Catat tanggal keputusan pemilik.

**`docs/langkah-4-pemilik.md`**, langkah pemilik setelah deploy:
1. Di Google Cloud Console proyek OAuth Difund, aktifkan **Google Drive API**.
2. Redeploy di Coolify.
3. Keluar dari Difund lalu masuk lagi dengan Google, dan centang izin Drive.
4. Isi Nama mitra, Budget, Tanggal mulai, dan Link konten tiap program. Unggah logo mitra bila ada; ini opsional.
5. Konektor Canva harus tersedia bagi tugas terjadwal "Pekerja Difund". Controller menyiapkan perubahan ini, dan pemilik menyetujuinya.
6. Uji: buat keputusan dengan tugas `konten gambar`, lalu jalankan pekerja.

- [ ] **Step 4: Jalankan semua tes, tsc, lint, dan `npm run build`**

Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "docs: panduan agen konten gambar, spesifikasi Drive, langkah pemilik"
```
