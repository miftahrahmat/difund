# Langkah 2: Laporan Analisis — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Claude (sesi terjadwal) bisa membaca panduan dan bahan dari Difund, lalu menulis laporan analisis per program lewat API agen. Pemilik membaca laporan di halaman **Laporan analisis**, bisa mencetaknya untuk rapat, dan menandai statusnya.

**Architecture:**
- Laporan disimpan di tab baru `Laporan` di spreadsheet konfigurasi: satu baris per laporan, isi terstruktur dalam satu sel JSON.
- Validasi dan aturan status adalah logika murni di `src/lib/laporan/`. `LaporanRepo` membaca dan menulis tab itu lewat `SheetsGateway`.
- API agen memakai `agentGuard` dari langkah 1.
- Panduan agen berupa konstanta teks di repo dan disajikan lewat `GET /api/agen/panduan`. Dengan begitu sesi terjadwal tidak perlu memasang repo sama sekali.
- Halaman laporan memakai pola halaman admin yang sudah ada, dengan server action untuk mengubah status.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript strict, Tailwind v4, zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md` (bagian 6.2 "API agen" dan "Panduan agen", 6.3 "Laporan analisis", 7, 8 langkah 2).

## Global Constraints

- Semua teks antarmuka, panduan, dan pesan error berbahasa Indonesia. Zona waktu tampilan `Asia/Jakarta`.
- Status laporan hanya `draf`, `siap dibahas`, `sudah dibahas`.
  - Token agen boleh membuat laporan berstatus `draf` atau `siap dibahas` (default `siap dibahas`), dan mengubah status di antara keduanya.
  - Token agen **tidak boleh** menetapkan `sudah dibahas`, dan tidak boleh mengubah laporan yang sudah `sudah dibahas`. Isi maupun status ditolak dengan 409.
  - Pemilik (sesi login) boleh mengubah status ke mana saja.
- Tab `Laporan` kolom A–I: `id`, `program_id`, `dari`, `sampai`, `judul`, `status`, `dibuat`, `diubah`, `isi_json`.
  - `isi_json` = JSON `{ ringkasan, temuan, usulan }`.
  - `dibuat` dan `diubah` = ISO 8601 UTC (`new Date().toISOString()`).
  - ID = `lap_` + 8 karakter hex huruf kecil.
- Tab `Laporan` dibuat otomatis pada penulisan pertama bila belum ada, dengan baris judul di A1:I1. Membaca daftar saat tab belum ada mengembalikan daftar kosong tanpa membuat tab.
- Batas isi:

  | Field | Batas |
  |---|---|
  | `judul` | 1–120 karakter |
  | `ringkasan` | 1–2000 |
  | `temuan` | 1–12 item. Tiap item: `judul` 1–160, `isi` 1–2000, `angka` 0–8 item `{label 1–60, nilai 1–60}` |
  | `usulan` | 0–12 item. Tiap item: `judul` 1–160, `alasan` 1–1000 |
  | `JSON.stringify(isi)` | ≤ 45000 karakter, pesan "Laporan terlalu panjang" |

- `dari` dan `sampai` berformat `YYYY-MM-DD`, tanggal yang benar-benar ada, `dari ≤ sampai`. `programId` harus ada di tab Program (404 "Program tidak ditemukan").
- **Penjaga data pribadi.** Laporan ditolak (400 "Laporan tidak boleh memuat email atau nomor telepon") bila salah satu teksnya memuat:
  - alamat email: `/[^\s@]+@[^\s@]+\.[^\s@]+/`; atau
  - nomor HP Indonesia: `/(?<!\d)(?:\+62|62|0)8\d{7,11}(?!\d)/`, diperiksa setelah spasi, titik, dan tanda hubung dibuang. Tidak boleh diawali atau diikuti angka, supaya nominal rupiah besar tidak tertolak.

  Teks yang diperiksa: judul, ringkasan, dan semua field teks temuan dan usulan.
- Baris tab yang rusak (JSON tidak sah, status tak dikenal, tanggal salah) dilewati di daftar dan dianggap tidak ada untuk `get(id)`. Baris rusak tidak boleh menjatuhkan halaman atau API.
- Respons API tidak pernah memuat token, `spreadsheetId`, atau rahasia lain. Galat lewat `errorResponse` (yang memakai `safeMessage`).
- Panduan agen tidak memuat token atau nilai rahasia apa pun. Header `Authorization` ditambahkan otomatis oleh environment sesi.

## Review Focus

1. **Agen mencoba menandai `sudah dibahas`.**
   - Lewat POST → 400. Lewat PATCH → 409.
   - PATCH ke laporan yang sudah `sudah dibahas` → 409 "Laporan sudah dibahas, tidak bisa diubah agen", dan baris di Sheets tidak berubah.
   - Pemilik lewat server action berhasil.
   - → tes di Task 2 dan Task 3.
2. **Laporan memuat email atau nomor HP donatur**, misalnya "0812-3456-7890" di dalam `isi` sebuah temuan → 400 dan tidak ada yang ditulis. Angka rupiah seperti "Rp 1.250.000" atau "Rp 812.345.678" **tidak** boleh tertolak. → tes di Task 1.
3. **Spreadsheet konfigurasi belum punya tab `Laporan`.** POST pertama membuat tab beserta judul kolomnya. GET daftar mengembalikan `[]` tanpa membuat tab. → tes di Task 2.
4. **Sel `isi_json` diedit manual sampai rusak.** Daftar tetap tampil tanpa baris itu. Halaman detailnya menampilkan "Laporan tidak ditemukan atau datanya rusak", bukan error 500. → tes di Task 2, ditambah pengecekan di Task 5.
5. **Teks laporan panjang dengan baris baru.** Tampil sebagai paragraf terpisah. Teks yang mirip HTML tampil sebagai teks biasa. → tes helper di Task 5.

---

### Task 1: Tipe, skema validasi, dan aturan status laporan

**Files:**
- Create: `src/lib/laporan/types.ts`, `src/lib/laporan/schema.ts`, `src/lib/laporan/status.ts`
- Test: `tests/lib/laporan/schema.test.ts`, `tests/lib/laporan/status.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // types.ts
  export const LAPORAN_STATUS = ["draf", "siap dibahas", "sudah dibahas"] as const;
  export type LaporanStatus = (typeof LAPORAN_STATUS)[number];
  export type Angka = { label: string; nilai: string };
  export type Temuan = { judul: string; isi: string; angka: Angka[] };
  export type Usulan = { judul: string; alasan: string };
  export type IsiLaporan = { ringkasan: string; temuan: Temuan[]; usulan: Usulan[] };
  export type Laporan = { id: string; programId: string; dari: ISODate; sampai: ISODate; judul: string;
    status: LaporanStatus; dibuat: string; diubah: string; isi: IsiLaporan };
  export type Pelaku = "agen" | "pemilik";
  // schema.ts
  export const laporanBaruSchema: z.ZodType<{ programId: string; dari: ISODate; sampai: ISODate; judul: string;
    status: "draf" | "siap dibahas"; isi: IsiLaporan }>;     // status default "siap dibahas"; menolak "sudah dibahas"
  export const laporanUbahSchema: z.ZodType<{ judul?: string; status?: LaporanStatus; isi?: IsiLaporan }>; // minimal satu field
  export function parseLaporanBaru(raw: unknown): { ok: true; data: z.infer<typeof laporanBaruSchema> } | { ok: false; error: string };
  export function parseLaporanUbah(raw: unknown): { ok: true; data: z.infer<typeof laporanUbahSchema> } | { ok: false; error: string };
  export function memuatDataPribadi(teks: string): boolean;
  export const MAKS_ISI_JSON = 45000;
  // status.ts
  export function bolehUbahStatus(dari: LaporanStatus, ke: LaporanStatus, oleh: Pelaku): boolean;
  export function bolehUbahIsi(status: LaporanStatus, oleh: Pelaku): boolean;
  export function labelStatus(s: LaporanStatus): string; // "Draf" | "Siap dibahas" | "Sudah dibahas"
  ```
  `parseLaporanBaru` dan `parseLaporanUbah` memeriksa skema, data pribadi, dan batas `MAKS_ISI_JSON`. `error` berisi satu pesan Indonesia (masalah pertama).

- [ ] **Step 1: Tulis tes yang gagal**

```ts
const valid = {
  programId: "sudan", dari: "2026-12-01", sampai: "2026-12-07", judul: "Analisis mingguan Sudan",
  isi: { ringkasan: "CTR turun.", temuan: [{ judul: "CTR turun", isi: "Dari 1,8% ke 1,2%.", angka: [{ label: "CTR", nilai: "1,2%" }] }], usulan: [] },
};
expect(parseLaporanBaru(valid)).toEqual({ ok: true, data: { ...valid, status: "siap dibahas" } });
expect(parseLaporanBaru({ ...valid, status: "sudah dibahas" }).ok).toBe(false);
expect(parseLaporanBaru({ ...valid, dari: "2026-12-08" }).ok).toBe(false);           // dari > sampai
expect(parseLaporanBaru({ ...valid, sampai: "2026-02-30" }).ok).toBe(false);         // tanggal tidak ada
expect(parseLaporanBaru({ ...valid, isi: { ...valid.isi, temuan: [] } }).ok).toBe(false);
expect(parseLaporanBaru({ ...valid, judul: "x".repeat(121) }).ok).toBe(false);
// data pribadi
const pribadi = { ...valid, isi: { ...valid.isi, temuan: [{ ...valid.isi.temuan[0], isi: "Hubungi 0812-3456-7890" }] } };
expect(parseLaporanBaru(pribadi)).toEqual({ ok: false, error: "Laporan tidak boleh memuat email atau nomor telepon" });
expect(memuatDataPribadi("donatur a.b@contoh.org")).toBe(true);
expect(memuatDataPribadi("+62 812 3456 7890")).toBe(true);
expect(memuatDataPribadi("Biaya Rp 1.250.000 dan Rp 812.345.678")).toBe(false);
expect(memuatDataPribadi("Raihan Rp 16.281.234.567")).toBe(false);          // "62812..." di tengah nominal
expect(memuatDataPribadi("CTR 0,8% pada 08.00")).toBe(false);
// panjang total
const panjang = { ...valid, isi: { ...valid.isi, temuan: Array.from({ length: 12 }, () => ({ judul: "t", isi: "x".repeat(2000), angka: Array.from({ length: 8 }, () => ({ label: "l".repeat(60), nilai: "n".repeat(60) })) })), usulan: Array.from({ length: 12 }, () => ({ judul: "u", alasan: "a".repeat(1000) })) } };
expect(parseLaporanBaru(panjang)).toEqual({ ok: false, error: "Laporan terlalu panjang" });
// ubah
expect(parseLaporanUbah({}).ok).toBe(false);
expect(parseLaporanUbah({ status: "draf" })).toEqual({ ok: true, data: { status: "draf" } });

// status
expect(bolehUbahStatus("draf", "siap dibahas", "agen")).toBe(true);
expect(bolehUbahStatus("siap dibahas", "draf", "agen")).toBe(true);
expect(bolehUbahStatus("siap dibahas", "sudah dibahas", "agen")).toBe(false);
expect(bolehUbahStatus("sudah dibahas", "siap dibahas", "agen")).toBe(false);
expect(bolehUbahStatus("sudah dibahas", "draf", "pemilik")).toBe(true);
expect(bolehUbahIsi("sudah dibahas", "agen")).toBe(false);
expect(bolehUbahIsi("siap dibahas", "agen")).toBe(true);
expect(labelStatus("siap dibahas")).toBe("Siap dibahas");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/laporan`
Expected: FAIL (modul belum ada)

- [ ] **Step 3: Tulis `types.ts`, `schema.ts`, `status.ts`**

Validasi tanggal memakai `addDays(d, 0) === d` dari `src/lib/dates.ts`, seperti di `src/app/api/agen/bahan/route.ts`. Semua string di-`trim()` sebelum batas panjang diperiksa.

- [ ] **Step 4: Jalankan tes**

Run: `npx vitest run tests/lib/laporan`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/laporan tests/lib/laporan
git commit -m "feat(laporan): tipe, validasi, penjaga data pribadi, dan aturan status"
```

### Task 2: `LaporanRepo` di tab `Laporan`

**Files:**
- Create: `src/lib/laporan/repo.ts`
- Test: `tests/lib/laporan/repo.test.ts` (memakai `FakeSheetsGateway`)

**Interfaces:**
- Consumes: tipe dan aturan dari Task 1; `SheetsGateway` (`src/lib/sheets/gateway.ts`)
- Produces:
  ```ts
  export const LAPORAN_TAB = "Laporan";
  export const LAPORAN_HEADER = ["id","program_id","dari","sampai","judul","status","dibuat","diubah","isi_json"];
  export type FilterLaporan = { programId?: string; status?: LaporanStatus; dari?: ISODate; sampai?: ISODate };
  export class LaporanTidakBoleh extends Error {}   // pesan dipakai apa adanya untuk 409
  export class LaporanRepo {
    constructor(gw: SheetsGateway, spreadsheetId: string, now?: () => Date, newId?: () => string);
    list(f?: FilterLaporan): Promise<Laporan[]>;        // urut dibuat menurun; baris rusak dilewati; tab tak ada → []
    get(id: string): Promise<Laporan | null>;            // rusak/tidak ada → null
    create(input: { programId; dari; sampai; judul; status: "draf" | "siap dibahas"; isi: IsiLaporan }): Promise<Laporan>;
    update(id: string, patch: { judul?: string; status?: LaporanStatus; isi?: IsiLaporan }, oleh: Pelaku): Promise<Laporan | null>; // null bila tidak ada
  }
  ```
  `update` melempar `LaporanTidakBoleh` dalam dua kasus:
  - agen mengubah isi atau judul laporan `sudah dibahas` → "Laporan sudah dibahas, tidak bisa diubah agen";
  - perubahan status yang tidak diizinkan `bolehUbahStatus` → "Perubahan status tidak diizinkan".

  `diubah` diperbarui pada setiap update.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("list tanpa tab Laporan → [] dan tidak membuat tab", async () => {
  expect(await repo.list()).toEqual([]);
  expect((await gw.listTabs(CFG)).map((t) => t.title)).not.toContain("Laporan");
});
it("create pertama membuat tab dengan judul kolom lalu menambah baris", async () => {
  const lap = await repo.create(input);
  expect(lap.id).toBe("lap_0a1b2c3d");                            // newId palsu
  expect(gw.snapshot(CFG, "Laporan")[0]).toEqual(LAPORAN_HEADER);
  const row = gw.snapshot(CFG, "Laporan")[1];
  expect(row.slice(0, 8)).toEqual(["lap_0a1b2c3d", "sudan", "2026-12-01", "2026-12-07", "Analisis mingguan Sudan", "siap dibahas", "2026-12-08T00:00:00.000Z", "2026-12-08T00:00:00.000Z"]);
  expect(JSON.parse(String(row[8]))).toEqual(input.isi);
});
it("list memfilter program, status, dan periode persis; urut dibuat menurun", ...);
it("baris dengan isi_json rusak dilewati list dan get → null", async () => {
  gw.seedTab(CFG, "Laporan", [LAPORAN_HEADER, ["lap_rusak", "sudan", "2026-12-01", "2026-12-07", "J", "siap dibahas", "t", "t", "{bukan json"]]);
  expect(await repo.list()).toEqual([]);
  expect(await repo.get("lap_rusak")).toBeNull();
});
it("update oleh agen: draf → siap dibahas dan isi diganti; diubah ikut berubah", ...);
it("update oleh agen pada laporan sudah dibahas melempar LaporanTidakBoleh dan baris tidak berubah", async () => {
  await repo.update(id, { status: "sudah dibahas" }, "pemilik");
  const before = gw.snapshot(CFG, "Laporan");
  await expect(repo.update(id, { judul: "Baru" }, "agen")).rejects.toThrow("Laporan sudah dibahas, tidak bisa diubah agen");
  expect(gw.snapshot(CFG, "Laporan")).toEqual(before);
});
it("update oleh agen ke sudah dibahas melempar 'Perubahan status tidak diizinkan'", ...);
it("update id tidak ada → null", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/laporan/repo.test.ts`
Expected: FAIL

- [ ] **Step 3: Tulis `repo.ts`**

- Baca rentang `Laporan!A2:I`.
- `update` menulis satu baris `Laporan!A{n}:I{n}` lewat `writeRanges`.
- Keberadaan tab dicek lewat `listTabs`. Tab dibuat dengan `addTab` lalu baris judul ditulis, seperti `ConfigRepo.ensureTabs`.
- `newId` default: `"lap_" + randomUUID().replace(/-/g, "").slice(0, 8)`.

- [ ] **Step 4: Jalankan tes**

Run: `npx vitest run tests/lib/laporan`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/laporan/repo.ts tests/lib/laporan/repo.test.ts
git commit -m "feat(laporan): repo tab Laporan di spreadsheet konfigurasi"
```

### Task 3: API agen untuk laporan dan panduan

**Files:**
- Create: `src/lib/laporan/createRepo.ts`, `src/app/api/agen/laporan/route.ts` (GET, POST), `src/app/api/agen/laporan/[id]/route.ts` (PATCH), `src/app/api/agen/panduan/route.ts` (GET), `src/lib/agen/panduan.ts`
- Test: `tests/api/agen-laporan.test.ts`, `tests/api/agen-panduan.test.ts`

**Interfaces:**
- Consumes:
  - `agentGuard` (`src/lib/agen/auth.ts`)
  - `createSheetsContext`, `repo.listPrograms` (`src/lib/config/createRepo.ts`)
  - `errorResponse` (`src/lib/pull/errors.ts`)
  - Task 1 dan Task 2
- Produces:
  - `createLaporanRepo(): Promise<{ laporan: LaporanRepo; config: ConfigRepo }>`: satu gateway untuk keduanya, `spreadsheetId = getEnv().CONFIG_SPREADSHEET_ID`.
  - `GET /api/agen/laporan?program=&status=&dari=&sampai=` → 200 `{ laporan: Laporan[] }`. Status atau tanggal tidak sah → 400.
  - `POST /api/agen/laporan` (JSON body = `laporanBaruSchema`) → 201 `{ laporan }`, atau 400, 404 "Program tidak ditemukan", 413 bila body > 100 KB.
  - `PATCH /api/agen/laporan/[id]` (JSON body = `laporanUbahSchema`) → 200 `{ laporan }`, atau 400, 404 "Laporan tidak ditemukan", 409 (pesan dari `LaporanTidakBoleh`). Selalu memanggil `update(..., "agen")`.
  - `GET /api/agen/panduan` → 200 `text/markdown; charset=utf-8` berisi `PANDUAN`.
  - `src/lib/agen/panduan.ts`: `export const PANDUAN: string`. Di task ini isinya kerangka judul saja; isi lengkap ditulis di Task 4.

- [ ] **Step 1: Tulis tes yang gagal**

Ikuti pola `tests/api/agen.test.ts`. Mock `createLaporanRepo` untuk tes route, kecuali satu tes integrasi yang memakai `LaporanRepo` asli di atas `FakeSheetsGateway`.

```ts
it("semua endpoint: 503 tanpa AGENT_TOKEN, 401 token salah (panjang sama); repo tidak disentuh", ...);
it("POST valid → 201, memanggil create dengan status default 'siap dibahas'", ...);
it("POST status 'sudah dibahas' → 400", ...);
it("POST program tidak ada → 404 {error:'Program tidak ditemukan'}", ...);
it("POST memuat nomor HP → 400 dengan pesan data pribadi; create tidak dipanggil", ...);
it("POST body bukan JSON → 400 {error:'Body harus JSON'}", ...);
it("PATCH ke laporan sudah dibahas → 409 dengan pesan LaporanTidakBoleh", ...);
it("PATCH id tidak ada → 404 {error:'Laporan tidak ditemukan'}", ...);
it("PATCH selalu sebagai agen: update dipanggil dengan oleh='agen'", ...);
it("GET meneruskan filter; status tak dikenal → 400", ...);
it("integrasi: POST lalu GET dengan FakeSheetsGateway mengembalikan laporan yang sama, respons tanpa 'spreadsheet'", ...);
it("panduan: 200 text/markdown, 503/401 sama seperti endpoint lain", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/api/agen-laporan.test.ts tests/api/agen-panduan.test.ts`
Expected: FAIL

- [ ] **Step 3: Implementasi**

- Route memakai `runtime = "nodejs"` dan `dynamic = "force-dynamic"`.
- Urutan pemeriksaan: auth → ukuran body → JSON → skema → program atau laporan ada → tulis.
- Ukuran body dicek dari `content-length` bila ada, dan dari panjang teks yang dibaca.

- [ ] **Step 4: Jalankan semua tes**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/laporan/createRepo.ts src/app/api/agen src/lib/agen/panduan.ts tests/api
git commit -m "feat(api): API agen untuk laporan analisis dan panduan"
```

### Task 4: Isi panduan agen dan panduan penyiapan

**Files:**
- Modify: `src/lib/agen/panduan.ts`
- Create: `docs/agen-setup.md`
- Test: `tests/lib/agen/panduan.test.ts`

**Interfaces:**
- Consumes: bentuk API dari Task 3, field `Bahan` dari langkah 1 (`src/lib/analysis/bahan.ts`)
- Produces: `PANDUAN` lengkap (Markdown, bahasa Indonesia)

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("memuat bagian wajib", () => {
  for (const judul of ["## Peranmu", "## Akses ke Difund", "## Analisis mingguan", "## Aturan isi laporan", "## Contoh body laporan", "## Sebelum mengirim", "## Akhir sesi"]) {
    expect(PANDUAN).toContain(judul);
  }
});
it("menyebut semua endpoint yang dipakai", () => {
  for (const ep of ["/api/agen/program", "/api/agen/bahan", "/api/agen/laporan"]) expect(PANDUAN).toContain(ep);
});
it("tidak memuat token atau pola rahasia", () => {
  expect(PANDUAN).not.toMatch(/Bearer\s+[A-Za-z0-9]{16,}/);
  expect(PANDUAN).not.toMatch(/[a-f0-9]{32,}/);
});
it("contoh body lolos parseLaporanBaru", () => {
  const json = PANDUAN.split("```json")[1].split("```")[0];
  expect(parseLaporanBaru(JSON.parse(json)).ok).toBe(true);
});
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/agen/panduan.test.ts`
Expected: FAIL

- [ ] **Step 3: Tulis `PANDUAN`**

Isinya, per bagian:

- **Peranmu.** Kamu Analis Difund untuk iklan Meta lembaga donasi Amal Sholeh. Pada tahap ini kamu hanya membaca bahan dan menulis laporan. Larangan:
  - tidak membuat tugas;
  - tidak mengubah iklan;
  - tidak mengakses Meta langsung;
  - tidak menulis ke spreadsheet.
- **Akses ke Difund.**
  - Alamat dasar: `https://indit.amalsholeh.com`.
  - Header `Authorization` ditambahkan otomatis oleh environment sesi. Jangan pernah menulis, mencetak, atau meminta token.
  - Kalau respons 401 atau 503: berhenti dan laporkan di akhir sesi. Jangan mencoba cara lain.
  - Kalau respons 409 atau 400: baca `error`, perbaiki, lalu kirim ulang sekali.
- **Analisis mingguan.** Prosedur bernomor:
  1. Tentukan periode: `sampai` = kemarin (WIB), `dari` = `sampai` − 6 hari. Pembanding = 7 hari sebelumnya.
  2. `GET /api/agen/program`. Proses program `aktif` yang punya kampanye.
  3. Per program, `GET /api/agen/laporan?program=<id>&dari=<dari>&sampai=<sampai>`. Kalau sudah ada, lewati program itu.
  4. `GET /api/agen/bahan` untuk periode ini dan periode pembanding.
  5. Susun laporan dengan aturan di bawah. Kirim `POST /api/agen/laporan` dengan status `siap dibahas`.
  6. Kalau `lengkap` = false atau ada bagian `ok: false`, tulis temuan "Keterbatasan data" yang menyebut bagian mana yang gagal.
- **Aturan isi laporan.**
  - Judul: "Analisis mingguan <nama program> <d MMM>–<d MMM yyyy>".
  - Ringkasan: 3–5 kalimat. Temuan: 3–8. Usulan: 2–6.
  - Setiap temuan punya `angka` yang diambil apa adanya dari bahan, dengan format Indonesia (Rp, koma desimal, persen).
  - Bandingkan dengan periode pembanding.
  - Bedakan fakta dari dugaan: dugaan ditulis "kemungkinan".
  - Donasi Metabase tidak bisa dipecah per iklan. Jangan menyimpulkan donasi per iklan.
  - Usulan harus konkret dan bisa menjadi tugas, misalnya:
    - tambah konten gambar untuk segmen X;
    - jeda iklan Y yang lelah;
    - geser anggaran ke penempatan Z;
    - uji teks pembuka baru.

    Sebutkan iklan, segmen, atau penempatannya, dan alasannya.
  - Tanpa data pribadi, tanpa email, tanpa nomor telepon. Jangan menyalin teks iklan lebih dari satu kalimat.
- **Contoh body laporan.** Satu blok ` ```json ` yang valid sesuai skema Task 1. Nilainya contoh dan jelas fiktif, dengan program `contoh`.
- **Sebelum mengirim.** Checklist:
  - periode benar;
  - semua angka ada di bahan;
  - tidak ada data pribadi;
  - jumlah temuan dan usulan dalam batas;
  - status `siap dibahas`.
- **Akhir sesi.** Tulis ringkasan pendek: program yang dilaporkan beserta id laporannya, program yang dilewati beserta alasannya, dan galat yang terjadi.

- [ ] **Step 4: Tulis `docs/agen-setup.md`**

Panduan untuk pemilik, langkah demi langkah:
1. Isi `AGENT_TOKEN` di Coolify (`openssl rand -hex 32`), lalu Redeploy.
2. Buat environment cloud Claude bernama "Difund agen": host `indit.amalsholeh.com` diizinkan, rahasia jaringan untuk host itu berisi header `Authorization: Bearer <AGENT_TOKEN>`, dan **tanpa repo**.
3. Buat tugas terjadwal "Analisis mingguan Difund" di environment itu. Setiap Senin sekitar 07.00 WIB, sesi baru setiap kali jalan, dengan prompt:
   ```
   Baca panduan di https://indit.amalsholeh.com/api/agen/panduan lalu jalankan bagian "Analisis mingguan" untuk semua program aktif.
   ```
4. Cara menjalankan tugas itu sekali secara manual untuk uji coba.
5. Cara mematikan: kosongkan `AGENT_TOKEN`, atau nonaktifkan tugas terjadwalnya.

- [ ] **Step 5: Jalankan tes**

Run: `npm test`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/lib/agen/panduan.ts docs/agen-setup.md tests/lib/agen
git commit -m "docs(agen): panduan analis mingguan dan langkah penyiapan"
```

### Task 5: Halaman Laporan analisis

**Files:**
- Create: `src/app/(admin)/laporan/page.tsx` (daftar), `src/app/(admin)/laporan/[id]/page.tsx` (detail), `src/app/(admin)/laporan/actions.ts` (server action status), `src/components/laporan/StatusForm.tsx` (client), `src/components/laporan/CetakButton.tsx` (client), `src/lib/laporan/tampil.ts`
- Modify: `src/components/Sidebar.tsx` (tambah "Laporan analisis" `/laporan` di MAIN, dan hapus "Analisis" dari SOON), `src/app/(admin)/layout.tsx` (kelas `print:hidden` pada Sidebar dan Topbar, `print:` tanpa border dan bayangan pada kartu utama)
- Test: `tests/lib/laporan/tampil.test.ts`, `tests/app/laporan-actions.test.ts`

**Interfaces:**
- Consumes: `createLaporanRepo` (Task 3), `labelStatus`, `bolehUbahStatus` (Task 1), `auth`, `isOwner`, `getEnv`, komponen `ui.tsx` (`card`, `CardHeader`, `PageHeader`, `Chip`, `th`, `td`, `btnPrimary`, `btnSecondary`), `LoadError`, `ErrorBox`
- Produces:
  ```ts
  // tampil.ts
  export function paragraf(teks: string): string[];                     // pecah di baris kosong atau \n, buang yang kosong, trim
  export function periodeLabel(dari: ISODate, sampai: ISODate): string;  // "1–7 Des 2026", "28 Nov–4 Des 2026", "29 Des 2026–4 Jan 2027"
  export function waktuLabel(iso: string): string;                       // WIB, "8 Des 2026 07.05"
  // actions.ts
  export async function ubahStatusLaporan(id: string, status: LaporanStatus): Promise<{ ok: true } | { ok: false; error: string }>;
  ```

- [ ] **Step 1: Tulis tes yang gagal**

```ts
expect(paragraf("Satu.\n\nDua.\nTiga.  ")).toEqual(["Satu.", "Dua.", "Tiga."]);
expect(paragraf("<b>x</b>")).toEqual(["<b>x</b>"]);                // dirender React sebagai teks
expect(periodeLabel("2026-12-01", "2026-12-07")).toBe("1–7 Des 2026");
expect(periodeLabel("2026-11-28", "2026-12-04")).toBe("28 Nov–4 Des 2026");
expect(periodeLabel("2026-12-29", "2027-01-04")).toBe("29 Des 2026–4 Jan 2027");
expect(waktuLabel("2026-12-08T00:05:00.000Z")).toBe("8 Des 2026 07.05");
// actions (pola tests/app/pengaturan-actions.test.ts)
it("bukan pemilik → {ok:false,error:'Belum login'} dan repo tidak disentuh", ...);
it("pemilik → update(id, {status}, 'pemilik') lalu revalidatePath('/laporan') dan ('/laporan/'+id)", ...);
it("status tak dikenal → {ok:false}", ...);
it("laporan tidak ada → {ok:false,error:'Laporan tidak ditemukan'}", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/laporan/tampil.test.ts tests/app/laporan-actions.test.ts`
Expected: FAIL

- [ ] **Step 3: Implementasi**

**Daftar `/laporan`:**
- `PageHeader` "Laporan analisis" dengan intro "Laporan dari Claude untuk dibahas di rapat."
- Filter status via query `?status=`, berupa tautan chip: Semua / Siap dibahas / Draf / Sudah dibahas.
- Tabel kolom: Judul (tautan ke detail), Program (nama dari `listPrograms`, atau id kalau tidak ada), Periode (`periodeLabel`), Status (`Chip`), Dibuat (`waktuLabel`).
- Kosong: "Belum ada laporan. Laporan dibuat Claude setiap Senin pagi setelah penyiapan di docs/agen-setup.md."

**Detail `/laporan/[id]`:**
- Kepala: judul, program · periode · dibuat.
- Tombol-tombol:
  - `CetakButton` (`window.print()`);
  - tautan "Lihat Data iklan" ke `/iklan?program=<id>&bulan=<YYYY-MM dari sampai>`;
  - `StatusForm`: select tiga status, tombol Simpan, memanggil `ubahStatusLaporan`, lalu menampilkan galat bila ada.
- Isi:
  - **Ringkasan:** paragraf.
  - **Temuan:** kartu bernomor, dengan judul, paragraf isi, dan `angka` sebagai pasangan label–nilai kecil.
  - **Usulan tindakan:** daftar bernomor 1..n, dengan judul tebal dan alasan.
- Laporan null: kartu "Laporan tidak ditemukan atau datanya rusak" dengan tautan kembali.

**Cetak:** sidebar, topbar, dan tombol (`print:hidden`) tidak ikut tercetak. Isi laporan memenuhi lebar halaman.

- [ ] **Step 4: Verifikasi**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: semua lulus.

Lalu periksa tampilan dengan data palsu, seperti di langkah 1:
- Buat halaman uji sementara di luar `(admin)` yang merender isi detail dan daftar dari `Laporan` palsu (teks panjang, 12 temuan, laporan tanpa usulan).
- Ambil tangkapan layar Playwright di lebar 1280 dan 390, ditambah satu dengan `page.emulateMedia({ media: "print" })`.
- Periksa tidak ada teks bertabrakan dan tampilan cetak tanpa sidebar.
- Hapus halaman uji sebelum commit.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(admin)/laporan" src/components/laporan src/lib/laporan/tampil.ts src/components/Sidebar.tsx "src/app/(admin)/layout.tsx" tests
git commit -m "feat(laporan): halaman daftar dan detail laporan analisis"
```

---

## Setelah merge dan deploy (bukan tugas kode)

Dilakukan oleh controller bersama pemilik, mengikuti `docs/agen-setup.md`. Setiap langkah yang mengubah environment atau membuat tugas terjadwal butuh persetujuan pemilik:
1. Pemilik mengisi `AGENT_TOKEN` di Coolify dan Redeploy.
2. Buat environment "Difund agen" (host `indit.amalsholeh.com`, tanpa repo). Rahasia `AGENT_TOKEN` disimpan lewat formulir aman, bukan lewat chat.
3. Uji sekali secara manual: satu sesi membaca panduan, lalu menulis satu laporan untuk satu program. Pemilik memeriksanya di `/laporan`.
4. Buat tugas terjadwal mingguan setiap Senin sekitar 07.00 WIB.
