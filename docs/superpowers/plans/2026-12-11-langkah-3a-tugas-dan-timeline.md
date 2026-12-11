# Langkah 3a: Keputusan Rapat, Tugas, dan Timeline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keputusan rapat menjadi tugas yang dikerjakan agen dan disetujui pemilik, dengan jejak yang bisa dilihat sebagai timeline.
- Claude mengusulkan keputusan dari rapat yang direkam Claude Meetings. Pemilik mengonfirmasi atau menolak di Difund, atau menulis keputusan sendiri lewat form.
- Konfirmasi melahirkan tugas berstatus `antre`. Sesi pekerja Claude mengambil tugas, memecahnya menjadi sub-tugas, mengerjakan brief/copy/storyboard, lalu meminta persetujuan.
- Pemilik menyetujui, meminta revisi dengan catatan, atau membatalkan.
- Setiap perubahan status dicatat di Riwayat. Dari Riwayat itu digambar timeline per keputusan.

**Architecture:**
- Tiga tab baru di spreadsheet konfigurasi: `Keputusan`, `Tugas`, `Riwayat`. Aturan status dan batas kewenangan adalah logika murni di `src/lib/tugas/`.
- Tiga repo kecil memakai satu helper tab bersama (`TabStore`). Alur yang menyentuh lebih dari satu tab ada di `src/lib/tugas/alur.ts`: konfirmasi keputusan, ubah status tugas beserta riwayat, buat sub-tugas.
- API agen baru di bawah `/api/agen/keputusan` dan `/api/agen/tugas`, dijaga `agentGuard`.
- Halaman pemilik baru **Tugas & rapat** (`/tugas`) memakai server action. Hanya server action yang bisa menetapkan `disetujui`, `revisi`, `dibatalkan`, atau mengonfirmasi keputusan.
- Panduan agen mendapat bagian **Pekerja**. Sesi pekerja terjadwal tiga kali sehari dibuat setelah deploy.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript strict, Tailwind v4, zod v4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md` (6.2 "Batas kewenangan token agen" dan jadwal pekerja, 6.3 "Rapat", "Tugas", "Status tugas", "Riwayat", "Penyimpanan", 6.8 "Timeline", 7, 8 langkah 3).

**Pembagian langkah 3. [keputusan pembuat rencana]** Langkah 3 di spec dipecah dua:
- **3a (rencana ini):** data, API, halaman, timeline, panduan pekerja. Sudah berguna sendiri.
- **3b (rencana berikutnya):** Gedung Difund, visual 3D yang membaca data 3a. Dipisah karena pekerjaannya murni tampilan, dan bisa ditinjau sendiri.

**Penyimpangan kecil dari spec. [keputusan pembuat rencana]**
- Spec menyebut `copy` dan `konten gambar` disetujui bersama sebagai satu paket konten. Paket konten baru ada di langkah 4. Di 3a, `copy` disetujui sendiri seperti `brief`.
- Status `selesai` di spec tidak dipakai. `disetujui` adalah akhir untuk jenis non-Meta, karena agen memang tidak boleh menyelesaikan tugas tanpa pemilik.
- Jenis `umum` ditambahkan untuk tugas induk dari keputusan rapat. Spec memberi contoh tugas induk ("tambah konten gambar") tanpa menyebut jenisnya.

## Global Constraints

- Semua teks antarmuka, panduan, dan pesan error berbahasa Indonesia. Zona waktu tampilan `Asia/Jakarta`.
- **Nilai tetap:**

  | Nama | Nilai |
  |---|---|
  | `PERAN` | `analis`, `strategi`, `copywriter`, `desainer`, `video editor`, `pengelola iklan` |
  | `JENIS_TUGAS` | `umum`, `brief`, `copy`, `konten gambar`, `storyboard video`, `iklan baru`, `jeda iklan`, `ubah anggaran` |
  | `TUGAS_STATUS` | `antre`, `dikerjakan`, `menunggu persetujuan`, `revisi`, `disetujui`, `dibatalkan` |
  | `KEPUTUSAN_STATUS` | `usulan`, `dikonfirmasi`, `ditolak` |

  `umum` adalah tugas induk yang dipecah agen menjadi sub-tugas, misalnya "Tambah 3 konten gambar usia 35–54". Status Meta (`disiapkan di Meta`, `tayang`, `gagal`) ditambahkan di langkah 5, bukan sekarang.
- **Batas kewenangan token agen (wajib dites):**
  - Keputusan: hanya membuat dengan status `usulan`. Tidak bisa mengubah atau mengonfirmasi keputusan.
  - Tugas: tidak bisa membuat tugas tingkat atas. Hanya sub-tugas, dengan syarat:
    - induknya tugas tingkat atas (tanpa induk);
    - status induk `antre`, `dikerjakan`, atau `revisi`;
    - paling banyak 10 sub-tugas per induk.
  - Ubah status: hanya dari `antre`, `dikerjakan`, atau `revisi`, ke `dikerjakan` atau `menunggu persetujuan`. Yang lain ditolak 409 "Perubahan status tidak diizinkan".
  - Ubah `hasil`: hanya saat status `antre`, `dikerjakan`, atau `revisi`. Selain itu 409 "Tugas sedang menunggu atau sudah selesai, tidak bisa diubah agen".
- **Pemilik (server action):**
  - `menunggu persetujuan` → `disetujui`.
  - `menunggu persetujuan` → `revisi`, catatan 1–1000 karakter wajib.
  - Semua status kecuali `disetujui` dan `dibatalkan` → `dibatalkan`.
  - `disetujui` dan `dibatalkan` final.
- **Tab dan kolom** (dibuat otomatis pada penulisan pertama, dengan baris judul di baris 1; membaca tab yang belum ada mengembalikan daftar kosong tanpa membuat tab):

  | Tab | Kolom |
  |---|---|
  | `Keputusan` A–L | `id`, `rapat_id`, `rapat_judul`, `program_id`, `laporan_id`, `teks`, `kutipan`, `rencana_json`, `status`, `oleh`, `dibuat`, `diubah` |
  | `Tugas` A–M | `id`, `keputusan_id`, `induk_id`, `program_id`, `jenis`, `peran`, `judul`, `isi`, `status`, `hasil`, `catatan_pemilik`, `dibuat`, `diubah` |
  | `Riwayat` A–G | `waktu`, `objek`, `objek_id`, `dari`, `ke`, `pelaku`, `catatan` |

  - ID: `kep_` / `tgs_` + 8 hex huruf kecil. Waktu: ISO 8601 UTC.
  - `rencana_json` = `[{jenis, peran, judul}]`. `oleh` = `agen` atau `pemilik`.
  - `objek` = `keputusan` atau `tugas`. `pelaku` = salah satu `PERAN` atau `pemilik`. Untuk perubahan oleh agen, pelaku = peran tugas itu. Usulan keputusan dari agen tercatat dengan pelaku `strategi`. `dari` kosong untuk pembuatan.
- **Batas isi:**

  | Field | Batas |
  |---|---|
  | keputusan `teks` | 1–500 |
  | `kutipan` | 0–1000 |
  | `rapatId`, `rapatJudul` | 0–200 |
  | `rencana` | 1–6 item, `judul` 1–160, `jenis` ∈ `JENIS_TUGAS`, `peran` ∈ `PERAN` |
  | tugas `judul` | 1–160 |
  | `isi` | 0–5000 |
  | `hasil` | 0–20000 |
  | `catatan` revisi | 1–1000 |

- **Penjaga data pribadi** (`memuatDataPribadi` dari `src/lib/laporan/schema.ts`) berlaku untuk semua teks yang dikirim lewat API agen (keputusan dan tugas). Pesan 400: "Isi tidak boleh memuat email atau nomor telepon". Input pemilik tidak diperiksa.
- Agen mengirim keputusan dengan `rapatId` dan `teks` yang sama persis dengan keputusan yang sudah ada → 409 "Keputusan ini sudah ada".
- **Konfirmasi keputusan aman diulang:**
  1. Tugas untuk keputusan itu dibuat hanya kalau belum ada tugas dengan `keputusan_id` tersebut, semuanya dalam satu `appendRows`.
  2. Status keputusan diubah.
  3. Riwayat ditulis.
  4. Laporan terkait (kalau ada) diubah ke `sudah dibahas`. Laporan yang tidak ditemukan diabaikan.
- Baris rusak di tab mana pun (status atau jenis tak dikenal, JSON tidak sah, id kosong) dilewati dan dianggap tidak ada. Baris rusak tidak boleh menjatuhkan halaman atau API.
- Respons API tidak pernah memuat token, `spreadsheetId`, atau rahasia. Galat lewat `errorResponse`.
- Semua route agen: `runtime = "nodejs"`, `dynamic = "force-dynamic"`, `agentGuard` sebagai pernyataan pertama, body lewat `bacaBodyJson`, tanpa log isi body atau header.
- **Putaran pekerja:** 08.00, 13.00, 19.00 WIB. Teks di Difund: "Dikerjakan pada putaran berikutnya, ±13.00", atau "besok ±08.00" setelah 19.00.

## Review Focus

1. **Agen melewati batas kewenangan.** Baris di Sheets tidak boleh berubah pada percobaan berikut:
   - PATCH status `disetujui`, `revisi`, atau `dibatalkan` → 400 (ditolak skema);
   - PATCH tugas yang sedang `menunggu persetujuan` atau sudah `disetujui` → 409;
   - PATCH `hasil` pada tugas `dibatalkan` → 409.

   → tes di Task 1 dan Task 4.
2. **Agen mencoba membuat rantai tugas sendiri.** Masing-masing harus ditolak:
   - POST tugas tanpa `indukId` → 400;
   - sub-tugas di bawah sub-tugas → 409;
   - di bawah induk `disetujui` atau `dibatalkan` → 409;
   - sub-tugas ke-11 → 409.

   → tes di Task 3 dan Task 4.
3. **Pemilik menekan Konfirmasi dua kali**, atau mengulang setelah penulisan status gagal di tengah jalan. Jumlah tugas tetap sama dengan jumlah rencana, tidak berlipat. → tes di Task 3.
4. **Satu rapat diproses dua kali oleh pekerja.** `GET /api/agen/keputusan?rapat=<id>` mengembalikan keputusan yang sudah ada, dan POST ulang dengan `rapatId` dan `teks` yang sama → 409. → tes di Task 2 dan Task 4.
5. **Sel `rencana_json` diedit manual sampai rusak**, atau status tugas diketik sembarangan di Sheets. Halaman `/tugas` tetap tampil tanpa baris itu. Halaman detailnya menampilkan "Tidak ditemukan atau datanya rusak". → tes di Task 2, ditambah pengecekan di Task 7.

---

### Task 1: Tipe, skema, aturan status, dan putaran pekerja

**Files:**
- Create: `src/lib/tugas/types.ts`, `src/lib/tugas/schema.ts`, `src/lib/tugas/status.ts`, `src/lib/tugas/putaran.ts`
- Test: `tests/lib/tugas/schema.test.ts`, `tests/lib/tugas/status.test.ts`, `tests/lib/tugas/putaran.test.ts`

**Interfaces:**
- Consumes: `memuatDataPribadi` (`src/lib/laporan/schema.ts`), `Pelaku` (`src/lib/laporan/types.ts`)
- Produces:
  ```ts
  // types.ts
  export const PERAN: readonly [...]; export type Peran;
  export const JENIS_TUGAS: readonly [...]; export type JenisTugas;
  export const TUGAS_STATUS: readonly [...]; export type TugasStatus;
  export const KEPUTUSAN_STATUS: readonly [...]; export type KeputusanStatus;
  export type RencanaTugas = { jenis: JenisTugas; peran: Peran; judul: string };
  export type Keputusan = { id; rapatId; rapatJudul; programId; laporanId; teks; kutipan;
    rencana: RencanaTugas[]; status: KeputusanStatus; oleh: Pelaku; dibuat; diubah };   // semua string kecuali yang bertipe
  export type Tugas = { id; keputusanId; indukId; programId; jenis: JenisTugas; peran: Peran; judul; isi;
    status: TugasStatus; hasil; catatanPemilik; dibuat; diubah };                       // indukId "" = tingkat atas
  export type Riwayat = { waktu; objek: "keputusan" | "tugas"; objekId; dari; ke; pelaku: Peran | "pemilik"; catatan };
  // schema.ts  (pola parse* sama dengan laporan: { ok: true; data } | { ok: false; error })
  export function parseKeputusanAgen(v: unknown);   // {programId, laporanId?, rapatId, rapatJudul?, teks, kutipan?, rencana}
  export function parseKeputusanPemilik(v: unknown); // sama, rapatId opsional, tanpa penjaga data pribadi
  export function parseSubTugasAgen(v: unknown);    // {indukId, jenis, peran, judul, isi?}
  export function parseUbahTugasAgen(v: unknown);   // {status?, hasil?} minimal satu; status ∈ {dikerjakan, menunggu persetujuan}
  export type KeputusanAgenInput; export type KeputusanPemilikInput; export type SubTugasAgenInput; export type UbahTugasAgenInput; // = data hasil parse masing-masing
  export const MAKS_SUB_TUGAS = 10;
  // status.ts
  export function bolehAgenUbahStatus(dari: TugasStatus, ke: TugasStatus): boolean;
  export function bolehAgenUbahHasil(status: TugasStatus): boolean;
  export function bolehPemilikUbahStatus(dari: TugasStatus, ke: TugasStatus): boolean;
  export function statusAktif(s: TugasStatus): boolean;   // antre | dikerjakan | revisi
  export function labelStatusTugas(s: TugasStatus): string; export function labelStatusKeputusan(s: KeputusanStatus): string;
  // putaran.ts
  export function putaranBerikutnya(now: Date): string;   // "±13.00" | "besok ±08.00"
  ```

- [ ] **Step 1: Tulis tes yang gagal**

```ts
// status.test.ts — tabel lengkap
for (const dari of ["antre", "dikerjakan", "revisi"] as const)
  for (const ke of ["dikerjakan", "menunggu persetujuan"] as const)
    expect(bolehAgenUbahStatus(dari, ke)).toBe(true);
for (const ke of ["disetujui", "revisi", "dibatalkan", "antre"] as const)
  expect(bolehAgenUbahStatus("dikerjakan", ke)).toBe(false);
for (const dari of ["menunggu persetujuan", "disetujui", "dibatalkan"] as const)
  expect(bolehAgenUbahStatus(dari, "dikerjakan")).toBe(false);
expect(bolehAgenUbahHasil("revisi")).toBe(true);
expect(bolehAgenUbahHasil("menunggu persetujuan")).toBe(false);
expect(bolehPemilikUbahStatus("menunggu persetujuan", "disetujui")).toBe(true);
expect(bolehPemilikUbahStatus("menunggu persetujuan", "revisi")).toBe(true);
expect(bolehPemilikUbahStatus("dikerjakan", "disetujui")).toBe(false);
expect(bolehPemilikUbahStatus("antre", "dibatalkan")).toBe(true);
expect(bolehPemilikUbahStatus("disetujui", "dibatalkan")).toBe(false);
expect(bolehPemilikUbahStatus("dibatalkan", "antre")).toBe(false);

// schema.test.ts
expect(parseKeputusanAgen({ programId: "p", rapatId: "m1", teks: "Tambah konten", rencana: [] }).ok).toBe(false);   // rencana min 1
expect(parseKeputusanAgen({ ...ok, teks: "hubungi 0812-3456-7890" })).toEqual({ ok: false, error: "Isi tidak boleh memuat email atau nomor telepon" });
expect(parseKeputusanAgen({ ...ok, rencana: [{ jenis: "terbang", peran: "strategi", judul: "x" }] }).ok).toBe(false);
expect(parseKeputusanPemilik({ ...ok, rapatId: undefined, teks: "WA 0812-3456-7890" }).ok).toBe(true);
expect(parseSubTugasAgen({ jenis: "brief", peran: "strategi", judul: "Brief" }).ok).toBe(false);          // tanpa indukId
expect(parseUbahTugasAgen({ status: "disetujui" }).ok).toBe(false);
expect(parseUbahTugasAgen({}).ok).toBe(false);
expect(parseUbahTugasAgen({ hasil: "x".repeat(20001) }).ok).toBe(false);
expect(parseUbahTugasAgen({ status: "menunggu persetujuan", oleh: "pemilik" })).toEqual({ ok: true, data: { status: "menunggu persetujuan" } }); // kunci asing dibuang

// putaran.test.ts (WIB = UTC+7)
expect(putaranBerikutnya(new Date("2026-12-14T00:30:00Z"))).toBe("±08.00");        // 07.30 WIB
expect(putaranBerikutnya(new Date("2026-12-14T01:00:00Z"))).toBe("±13.00");        // tepat 08.00 → berikutnya
expect(putaranBerikutnya(new Date("2026-12-14T09:00:00Z"))).toBe("±19.00");        // 16.00 WIB
expect(putaranBerikutnya(new Date("2026-12-14T12:30:00Z"))).toBe("besok ±08.00");  // 19.30 WIB
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/tugas`
Expected: FAIL, modul tidak ditemukan.

- [ ] **Step 3: Implementasi** sesuai Interfaces dan Global Constraints. Skema zod memakai `.trim()` dan pesan berbahasa Indonesia seperti `src/lib/laporan/schema.ts`. Penjaga data pribadi memeriksa semua field teks setelah validasi bentuk (`superRefine` atau pemeriksaan setelah parse).

- [ ] **Step 4: Jalankan dan pastikan lulus**

Run: `npx vitest run tests/lib/tugas && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/tugas tests/lib/tugas
git commit -m "feat(tugas): tipe, skema, aturan status, dan putaran pekerja"
```

---

### Task 2: TabStore dan repo Keputusan, Tugas, Riwayat

**Files:**
- Create: `src/lib/sheets/tabStore.ts`, `src/lib/tugas/repo.ts`, `src/lib/tugas/createRepo.ts`
- Test: `tests/lib/sheets/tabStore.test.ts`, `tests/lib/tugas/repo.test.ts`

**Interfaces:**
- Consumes: `SheetsGateway`, `FakeSheetsGateway` (tes), `createSheetsContext`, `LaporanRepo`, tipe Task 1
- Produces:
  ```ts
  // tabStore.ts — perilaku tab sama dengan LaporanRepo (tabAda, ensureTab tahan balapan, header di A1 bila kosong)
  export class TabStore {
    constructor(gw: SheetsGateway, spreadsheetId: string, tab: string, header: string[]);
    rows(): Promise<CellValue[][]>;                    // baris 2.., [] bila tab tak ada (tidak membuat tab)
    append(rows: CellValue[][]): Promise<void>;        // ensureTab lalu satu appendRows
    writeRow(index: number, row: CellValue[]): Promise<void>; // index 0 = baris data pertama (baris 2)
  }
  // repo.ts
  export class KeputusanRepo { list(f?: { status?; rapatId?; programId? }): Promise<Keputusan[]>; get(id); create(input): Promise<Keputusan>;
    update(id, patch: Partial<Pick<Keputusan, "teks"|"kutipan"|"rencana"|"status"|"programId"|"laporanId">>): Promise<Keputusan | null>; }
  export class TugasRepo { list(f?: { status?: TugasStatus[]; programId?; keputusanId?; indukId? }): Promise<Tugas[]>; get(id);
    createMany(inputs): Promise<Tugas[]>;   // satu append
    update(id, patch: Partial<Pick<Tugas, "status"|"hasil"|"catatanPemilik">>): Promise<Tugas | null>; }
  export class RiwayatRepo { list(f?: { objekId?: string[] }): Promise<Riwayat[]>; append(entries: Riwayat[]): Promise<void>; }
  // Semua repo: konstruktor (gw, spreadsheetId, now?, newId?) seperti LaporanRepo. list diurutkan dibuat/waktu naik.
  // createRepo.ts
  export async function createKerjaRepo(): Promise<{ keputusan: KeputusanRepo; tugas: TugasRepo; riwayat: RiwayatRepo; laporan: LaporanRepo; config: ConfigRepo }>;
  ```
  Repo hanya menyimpan. Aturan kewenangan ada di Task 3, bukan di repo.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("TabStore: rows() pada tab yang belum ada → [] dan tab tidak dibuat");
it("TabStore: append pertama membuat tab dengan header lalu menambah baris");
it("TabStore: addTab gagal tetapi tab sudah ada (balapan) → tetap menambah baris");
it("KeputusanRepo: create lalu list({ rapatId }) mengembalikan keputusan itu dengan rencana utuh");
it("KeputusanRepo: rencana_json rusak, status tak dikenal, atau id kosong → baris dilewati, get → null");
it("TugasRepo: createMany 3 tugas → satu panggilan appendRows, id tgs_ 8 hex, status antre");
it("TugasRepo: list({ status: ['antre','revisi'] }) hanya mengembalikan status itu");
it("TugasRepo: baris dengan jenis/peran/status tak dikenal dilewati");
it("TugasRepo: update menulis tepat satu baris yang benar dan memperbarui diubah");
it("RiwayatRepo: append lalu list({ objekId: [a, b] }) urut menurut waktu");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/sheets/tabStore.test.ts tests/lib/tugas/repo.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementasi.** `LaporanRepo` tidak diubah.

- [ ] **Step 4: Jalankan**

Run: `npm test && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/sheets/tabStore.ts src/lib/tugas tests/lib/sheets/tabStore.test.ts tests/lib/tugas
git commit -m "feat(tugas): repo Keputusan, Tugas, dan Riwayat di spreadsheet konfigurasi"
```

---

### Task 3: Alur kerja dan timeline

**Files:**
- Create: `src/lib/tugas/alur.ts`, `src/lib/tugas/timeline.ts`
- Test: `tests/lib/tugas/alur.test.ts`, `tests/lib/tugas/timeline.test.ts`

**Interfaces:**
- Consumes: repo Task 2 (dites dengan `FakeSheetsGateway`), aturan status Task 1
- Produces:
  ```ts
  // alur.ts
  export class AlurTidakBoleh extends Error {}   // → 409 di API, pesan ke pemilik di action
  export type Repos = { keputusan: KeputusanRepo; tugas: TugasRepo; riwayat: RiwayatRepo; laporan: LaporanRepo };
  export async function usulkanKeputusan(r: Repos, input: KeputusanAgenInput): Promise<Keputusan>;   // duplikat rapatId+teks → AlurTidakBoleh("Keputusan ini sudah ada"); riwayat pelaku "strategi"
  export async function buatKeputusanPemilik(r: Repos, input: KeputusanPemilikInput): Promise<{ keputusan: Keputusan; tugas: Tugas[] }>; // langsung dikonfirmasi + tugas
  export async function konfirmasiKeputusan(r: Repos, id: string, edit?: { teks?; kutipan?; rencana? }): Promise<{ keputusan: Keputusan; tugas: Tugas[] } | null>;
  export async function tolakKeputusan(r: Repos, id: string): Promise<Keputusan | null>;
  export async function buatSubTugas(r: Repos, input: SubTugasAgenInput): Promise<Tugas | null>;    // null bila induk tak ada
  export async function ubahTugasAgen(r: Repos, id: string, patch: { status?; hasil? }): Promise<Tugas | null>;
  export async function ubahStatusTugasPemilik(r: Repos, id: string, ke: TugasStatus, catatan?: string): Promise<Tugas | null>;
  // timeline.ts
  export type LangkahTimeline = { waktu: string; judul: string; dari: string; ke: string; pelaku: string; catatan: string };
  export function susunTimeline(k: Keputusan, tugas: Tugas[], riwayat: Riwayat[]): { lewat: LangkahTimeline[]; belum: Tugas[] };
  // lewat: riwayat keputusan + semua tugasnya, urut waktu naik, judul = teks keputusan / judul tugas.
  // belum: tugas yang statusnya bukan disetujui/dibatalkan, urut dibuat.
  ```
- Aturan yang ditegakkan di sini:
  - konfirmasi/tolak hanya dari `usulan`, kalau tidak `AlurTidakBoleh("Keputusan sudah diproses")`;
  - syarat sub-tugas dari Global Constraints (pesan 409: "Induk tidak bisa diberi sub-tugas", "Sub-tugas tidak boleh punya sub-tugas", "Sub-tugas maksimal 10");
  - sub-tugas mewarisi `keputusanId` dan `programId` induk;
  - setiap perubahan status dan setiap tugas baru menulis Riwayat, dengan pelaku sesuai Global Constraints.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("konfirmasi membuat satu tugas antre per rencana, status dikonfirmasi, riwayat ditulis, laporan → sudah dibahas");
it("konfirmasi dua kali → panggilan kedua AlurTidakBoleh, jumlah tugas tetap");
it("konfirmasi diulang setelah update status gagal (tugas sudah ada, keputusan masih usulan) → tidak membuat tugas baru");
it("konfirmasi dengan edit rencana memakai rencana hasil edit");
it("konfirmasi dengan laporanId yang tidak ada → tetap berhasil");
it("tolak → ditolak, tidak ada tugas");
it("usulkan duplikat rapatId+teks → AlurTidakBoleh 'Keputusan ini sudah ada'; rapatId sama, teks beda → boleh");
it("sub-tugas di bawah sub-tugas / induk disetujui / induk dibatalkan / ke-11 → AlurTidakBoleh, tidak ada baris baru");
it("sub-tugas mewarisi keputusanId dan programId induk, status antre, riwayat pelaku = peran induk");
it("agen dikerjakan → menunggu persetujuan: berhasil, riwayat pelaku = peran tugas");
it("agen ke disetujui atau pada tugas menunggu persetujuan → AlurTidakBoleh, baris tidak berubah");
it("pemilik revisi tanpa catatan → AlurTidakBoleh 'Catatan revisi wajib diisi'; dengan catatan → catatanPemilik terisi, riwayat memuat catatan");
it("agen mengirim hasil saat revisi → berhasil, catatanPemilik tetap");
// timeline.test.ts
it("susunTimeline menggabungkan riwayat keputusan dan tugasnya urut waktu, tugas aktif masuk 'belum'");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/tugas/alur.test.ts tests/lib/tugas/timeline.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementasi.** Urutan konfirmasi mengikuti Global Constraints ("Konfirmasi keputusan aman diulang").

- [ ] **Step 4: Jalankan**

Run: `npm test && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/tugas tests/lib/tugas
git commit -m "feat(tugas): alur konfirmasi, sub-tugas, perubahan status, dan timeline"
```

---

### Task 4: API agen untuk keputusan dan tugas

**Files:**
- Create: `src/app/api/agen/keputusan/route.ts` (GET, POST), `src/app/api/agen/tugas/route.ts` (GET, POST), `src/app/api/agen/tugas/[id]/route.ts` (GET, PATCH)
- Test: `tests/api/agen-keputusan.test.ts`, `tests/api/agen-tugas.test.ts`

**Interfaces:**
- Consumes: `agentGuard`, `bacaBodyJson`, `errorResponse`, `createKerjaRepo`, skema Task 1, alur Task 3
- Produces:

  | Endpoint | Respons |
  |---|---|
  | `GET /api/agen/keputusan?rapat=&status=&program=` | `{ keputusan: Keputusan[] }`. Param kosong = tanpa filter. Status tak dikenal → 400 "Status tidak dikenal". |
  | `POST /api/agen/keputusan` | 201 `{ keputusan }`. Program tak ada → 404 "Program tidak ditemukan". Laporan disebut tapi tak ada → 404 "Laporan tidak ditemukan". |
  | `GET /api/agen/tugas?status=antre,revisi&program=` | `{ tugas: Tugas[] }`. `status` dipisah koma, tiap nilai harus dikenal. |
  | `POST /api/agen/tugas` | 201 `{ tugas }`. Induk tak ada → 404 "Tugas induk tidak ditemukan". |
  | `GET /api/agen/tugas/:id` | `{ tugas, subTugas, keputusan, riwayat }`, atau 404 "Tugas tidak ditemukan". |
  | `PATCH /api/agen/tugas/:id` | `{ tugas }`, atau 404. |

  `AlurTidakBoleh` → 409 `{ error: message }`. Lainnya → `errorResponse`.
- Urutan tiap handler: guard → body → parse (400) → cek keberadaan (404) → alur → respons. Pola dan tes mengikuti `src/app/api/agen/laporan` dan `tests/api/agen-laporan.test.ts`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("semua handler: tanpa token → 503/401 dan createKerjaRepo tidak dipanggil");
it("POST keputusan tanpa rencana → 400; dengan email di kutipan → 400; program tak ada → 404; sukses → 201 status usulan");
it("POST keputusan duplikat → 409 'Keputusan ini sudah ada'");
it("GET keputusan?rapat=m1 → hanya keputusan rapat m1; ?rapat= kosong → semua");
it("POST tugas tanpa indukId → 400; induk tak ada → 404; induk sub-tugas → 409");
it("PATCH tugas status disetujui → 400 (skema); ke tugas menunggu persetujuan → 409; body dengan oleh:'pemilik' tetap diperlakukan sebagai agen");
it("PATCH hasil saat dikerjakan → 200 dan riwayat tidak bertambah (tanpa perubahan status)");
it("GET tugas?status=antre,revisi → dua status itu saja; ?status=terbang → 400");
it("integrasi FakeSheetsGateway: POST keputusan → konfirmasi lewat alur → GET tugas?status=antre melihat tugasnya");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/api/agen-keputusan.test.ts tests/api/agen-tugas.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementasi.**

- [ ] **Step 4: Jalankan**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: semua lulus.

- [ ] **Step 5: Commit**

```bash
git add src/app/api/agen/keputusan src/app/api/agen/tugas tests/api
git commit -m "feat(agen): API keputusan dan tugas untuk sesi pekerja"
```

---

### Task 5: Panduan pekerja dan penyiapan

**Files:**
- Modify: `src/lib/agen/panduan.ts`, `docs/agen-setup.md`
- Test: `tests/lib/agen/panduan.test.ts`

**Interfaces:**
- Consumes: bentuk API Task 4, nilai tetap Task 1
- Produces: bagian baru di `PANDUAN`, tanpa mengubah bagian "Analisis mingguan" kecuali bagian "Peranmu" yang diperluas.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("memuat bagian pekerja", () => {
  for (const j of ["## Pekerja", "## Memproses rapat", "## Mengerjakan tugas", "## Contoh body keputusan", "## Contoh body sub-tugas"])
    expect(PANDUAN).toContain(j);
});
it("menyebut endpoint baru", () => {
  for (const ep of ["/api/agen/keputusan", "/api/agen/tugas"]) expect(PANDUAN).toContain(ep);
});
it("contoh body keputusan lolos parseKeputusanAgen", () => { /* blok ```json setelah "## Contoh body keputusan" */ });
it("contoh body sub-tugas lolos parseSubTugasAgen (dengan indukId contoh)", () => { /* idem */ });
it("menyebut semua nilai PERAN dan status yang boleh dipakai agen", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/agen/panduan.test.ts`
Expected: FAIL.

- [ ] **Step 3: Tulis isi.**

- **Peranmu** diperluas: peran-peran agen dan arti tiap peran. Larangan tetap berlaku:
  - tidak menyentuh Meta;
  - tidak menulis ke spreadsheet langsung;
  - tidak membuat tugas tingkat atas;
  - tidak menyetujui apa pun.
- **Pekerja** (prompt sesi: "jalankan bagian Pekerja"). Urutan: Memproses rapat, lalu Mengerjakan tugas, lalu Akhir sesi.
- **Memproses rapat:**
  1. Lewat konektor Claude Meetings, cari rapat 3 hari terakhir yang judulnya memuat "iklan" (tidak peka huruf besar).
  2. Untuk tiap rapat, `GET /api/agen/keputusan?rapat=<id rapat>`. Kalau sudah ada, lewati rapat itu.
  3. Untuk tiap keputusan rapat yang menyangkut iklan, kirim `POST /api/agen/keputusan`:
     - `kutipan` pendek dari ringkasan rapat;
     - `laporanId` bila rapat membahas laporan tertentu (cari dengan `GET /api/agen/laporan?program=…&status=siap dibahas`);
     - `rencana` 1–6 tugas tingkat atas, biasanya satu tugas `umum` berperan `strategi`.
  4. Tanpa konektor Meetings: lewati bagian ini dan sebut di akhir sesi.
- **Mengerjakan tugas:**
  1. `GET /api/agen/tugas?status=antre,revisi`.
  2. Untuk tiap tugas:
     - `umum`: pecah menjadi sub-tugas dengan `POST /api/agen/tugas` (maks 10). Ubah induk ke `dikerjakan`. Setelah semua sub-tugas `disetujui`, kirim ringkasan di `hasil` dan ubah ke `menunggu persetujuan`.
     - `brief`, `copy`, `storyboard video`: ubah ke `dikerjakan`, tulis hasil dalam Markdown di `hasil`, lalu ubah ke `menunggu persetujuan`.
     - `revisi`: baca `catatanPemilik`, perbaiki `hasil`, lalu kirim lagi ke `menunggu persetujuan`.
     - `konten gambar`, `iklan baru`, `jeda iklan`, `ubah anggaran`: belum didukung pada tahap ini. Biarkan `antre` dan sebut di akhir sesi.
- **Aturan isi:** fakta program hanya dari laporan, bahan, dan isi tugas, tidak dikarang. Nomor WA atau kontak lembaga ditulis sebagai `[nomor WA lembaga]`, karena penjaga data pribadi menolak nomor telepon. Aturan tanggal dan rupiah sama dengan laporan.
- **Penanganan galat:** sama dengan bagian Akses ke Difund. 409 berarti jangan kirim ulang.
- **Akhir sesi:** daftar keputusan yang diusulkan, tugas yang dikerjakan atau dikirim untuk persetujuan, tugas yang dilewati beserta alasannya, dan galat.

`docs/agen-setup.md` mendapat bagian baru **"Pekerja tiga kali sehari"**:
- tugas terjadwal "Pekerja Difund" di environment "Difund agen", sesi baru setiap kali jalan, prompt `Baca panduan di https://indit.amalsholeh.com/api/agen/panduan lalu jalankan bagian "Pekerja".`;
- jadwal sekitar 08.00, 13.00, dan 19.00 WIB;
- konektor **Claude Meetings** ditambahkan pada tugas terjadwal itu lewat halaman pengaturannya di claude.ai;
- rapat iklan diberi judul yang memuat kata "iklan", dan Claude Meetings dikirim ke rapat itu.

- [ ] **Step 4: Jalankan**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/agen/panduan.ts docs/agen-setup.md tests/lib/agen/panduan.test.ts
git commit -m "docs(agen): panduan pekerja untuk rapat dan tugas"
```

---

### Task 6: Server action pemilik dan halaman keputusan

**Files:**
- Create: `src/app/(admin)/tugas/actions.ts`, `src/app/(admin)/tugas/keputusan/baru/page.tsx`, `src/app/(admin)/tugas/keputusan/[id]/page.tsx`, `src/components/tugas/KeputusanForm.tsx` (client), `src/components/tugas/Timeline.tsx`
- Modify: `src/components/laporan/LaporanView.tsx` (tautan "Catat keputusan dari laporan ini" ke `/tugas/keputusan/baru?laporan=<id>&program=<programId>`, `print:hidden`)
- Test: `tests/app/tugas-actions.test.ts`

**Interfaces:**
- Consumes: `auth`, `isOwner`, `getEnv`, `safeMessage`, `createKerjaRepo`, alur Task 3, `susunTimeline`, `ui.tsx`, `paragraf`/`waktuLabel` (`src/lib/laporan/tampil.ts`)
- Produces:
  ```ts
  // actions.ts — semua: cek pemilik dulu ({ok:false,error:"Belum login"}, repo tidak disentuh), AlurTidakBoleh → {ok:false,error:message}, lainnya safeMessage
  export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
  export async function catatKeputusan(input: unknown): Promise<ActionResult<{ id: string }>>;                 // buatKeputusanPemilik
  export async function konfirmasiKeputusanAction(id: string, edit: unknown): Promise<ActionResult>;
  export async function tolakKeputusanAction(id: string): Promise<ActionResult>;
  export async function setujuiTugas(id: string): Promise<ActionResult>;
  export async function mintaRevisiTugas(id: string, catatan: string): Promise<ActionResult>;
  export async function batalkanTugas(id: string): Promise<ActionResult>;
  // tiap action yang berhasil: revalidatePath("/tugas") plus halaman detail yang terkait
  ```
- **Halaman `keputusan/baru`:**
  - Form: program (pilihan program aktif), laporan terkait (opsional, terisi dari query), teks keputusan, kutipan, dan baris rencana (jenis, peran, judul). Tombol "Tambah baris", maksimal 6.
  - Simpan memanggil `catatKeputusan`, lalu menuju detail keputusan.
- **Halaman `keputusan/[id]`:**
  - Kepala: teks, program, rapat (judul atau "Dicatat pemilik"), laporan terkait (tautan), status, dan waktu.
  - Status `usulan`: `KeputusanForm` dalam mode sunting (teks, kutipan, rencana) dengan tombol **Konfirmasi** dan **Tolak**. Di bawah Konfirmasi ada teks "Tugas mulai dikerjakan pada putaran berikutnya, ±13.00" (`putaranBerikutnya`).
  - Status lain: daftar tugasnya (tautan ke detail tugas), lalu `Timeline`.
  - `Timeline` menampilkan langkah yang sudah lewat (waktu WIB, judul, "dari → ke", pelaku, catatan) dan yang belum (judul + status).
  - Data null atau rusak: kartu "Tidak ditemukan atau datanya rusak" dengan tautan kembali ke `/tugas`.

- [ ] **Step 1: Tulis tes yang gagal** (pola `tests/app/laporan-actions.test.ts`)

```ts
it("setiap action: bukan pemilik → {ok:false,error:'Belum login'}, createKerjaRepo tidak dipanggil");
it("konfirmasiKeputusanAction memanggil konfirmasiKeputusan dengan edit yang sudah divalidasi lalu revalidatePath");
it("konfirmasi pada keputusan yang sudah diproses → {ok:false,error:'Keputusan sudah diproses'}");
it("mintaRevisiTugas dengan catatan kosong → {ok:false,error:'Catatan revisi wajib diisi'}");
it("setujuiTugas pada tugas dikerjakan → {ok:false,error:'Perubahan status tidak diizinkan'}");
it("galat lain → pesan aman tanpa spreadsheetId");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/app/tugas-actions.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementasi.**

- [ ] **Step 4: Jalankan**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: semua lulus.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(admin)/tugas" src/components/tugas src/components/laporan/LaporanView.tsx tests/app/tugas-actions.test.ts
git commit -m "feat(tugas): konfirmasi keputusan, form keputusan, dan timeline"
```

---

### Task 7: Halaman Tugas & rapat dan kartu persetujuan

**Files:**
- Create: `src/app/(admin)/tugas/page.tsx`, `src/app/(admin)/tugas/[id]/page.tsx`, `src/components/tugas/PersetujuanForm.tsx` (client), `src/components/tugas/TugasView.tsx`
- Modify: `src/components/Sidebar.tsx` (tambah "Tugas & rapat" `/tugas` di MAIN setelah "Laporan analisis"), `src/components/Topbar.tsx` (judul untuk `/tugas`)
- Test: `tests/lib/tugas/papan.test.ts`

**Interfaces:**
- Consumes: action Task 6, repo Task 2, `putaranBerikutnya`, `labelStatusTugas`, `paragraf`, `waktuLabel`
- Produces:
  ```ts
  // src/lib/tugas/papan.ts
  export type KolomPapan = "Antre" | "Dikerjakan" | "Revisi" | "Menunggu kamu" | "Selesai";
  export function susunPapan(tugas: Tugas[], now: Date): Record<KolomPapan, Tugas[]>;
  // Selesai = disetujui dengan diubah ≤ 7 hari terakhir; dibatalkan tidak tampil
  export function menungguKamu(keputusan: Keputusan[], tugas: Tugas[]): { usulan: Keputusan[]; tugas: Tugas[] };
  ```
- **Halaman `/tugas`** (`PageHeader` "Tugas & rapat", intro "Keputusan rapat dan pekerjaan agen."):
  1. **Menunggu kamu.** Usulan keputusan (tautan ke detail) dan tugas `menunggu persetujuan` (tautan), dengan jumlahnya. Kalau kosong: "Tidak ada yang menunggu kamu."
  2. **Papan.** Kolom `susunPapan`. Tiap kartu berisi judul, peran, program, dan jenis. Di layar kecil, kolom ditumpuk ke bawah.
  3. **Keputusan.** 20 terakhir, dengan status dan kemajuan "x dari y tugas disetujui". Tombol "Catat keputusan" ke `/tugas/keputusan/baru`.
- **Halaman `/tugas/[id]`:**
  - Kepala: judul, jenis · peran · program, status, dan keputusan asal (tautan).
  - Isi tugas: paragraf. Hasil: paragraf, kosong = "Belum ada hasil". Catatan revisi terakhir kalau ada.
  - Tugas induk (tautan) dan daftar sub-tugas.
  - Riwayat tugas.
  - `PersetujuanForm`:
    - status `menunggu persetujuan`: **Setujui**, dan **Minta revisi** dengan textarea catatan wajib;
    - status aktif: teks "Dikerjakan pada putaran berikutnya, <putaranBerikutnya>";
    - semua status kecuali `disetujui`/`dibatalkan`: **Batalkan**, dengan konfirmasi `window.confirm`.
  - Untuk jenis `konten gambar`, `iklan baru`, `jeda iklan`, `ubah anggaran`: catatan "Pemasangan ke Meta dan unggah gambar tersedia di langkah berikutnya."
  - Null atau rusak: kartu "Tidak ditemukan atau datanya rusak".

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("susunPapan memetakan status ke kolom; disetujui 8 hari lalu dan dibatalkan tidak tampil");
it("menungguKamu mengambil usulan dan tugas menunggu persetujuan saja");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/tugas/papan.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementasi.** Teks dirender sebagai teks React, tanpa `dangerouslySetInnerHTML`. Jangan memformat ulang file yang tidak diubah.

- [ ] **Step 4: Verifikasi**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: semua lulus.

Lalu periksa tampilan dengan data palsu, seperti di langkah 2:
- Buat halaman uji sementara di luar `(admin)` yang merender `/tugas`, detail tugas `menunggu persetujuan`, detail tugas dengan hasil panjang, dan detail keputusan `usulan`.
- Ambil tangkapan layar Playwright di lebar 1280 dan 390.
- Periksa tidak ada teks bertabrakan atau meluap.
- Hapus halaman uji sebelum commit.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(admin)/tugas" src/components/tugas src/lib/tugas/papan.ts src/components/Sidebar.tsx src/components/Topbar.tsx tests/lib/tugas/papan.test.ts
git commit -m "feat(tugas): halaman Tugas & rapat dan kartu persetujuan"
```

---

## Setelah merge dan deploy (bukan tugas kode)

Dilakukan oleh controller bersama pemilik. Setiap langkah butuh persetujuan pemilik:
1. Buat tugas terjadwal "Pekerja Difund" di environment "Difund agen" sesuai `docs/agen-setup.md`.
2. Pemilik menambahkan konektor Claude Meetings pada tugas terjadwal itu di claude.ai. Konektor tidak bisa ditambahkan dari sesi.
3. Uji coba:
   1. Pemilik mencatat satu keputusan lewat form, misalnya "Buat brief konten gambar usia 35–54".
   2. Jalankan pekerja sekali.
   3. Periksa ada sub-tugas, dan brief menunggu persetujuan.
   4. Minta revisi sekali, jalankan pekerja lagi, lalu setujui.
4. Uji rapat: satu rapat berjudul "... iklan ..." direkam Claude Meetings. Setelah putaran pekerja, usulan keputusan muncul di "Menunggu kamu".
