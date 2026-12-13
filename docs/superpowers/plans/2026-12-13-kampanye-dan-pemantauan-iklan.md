# Kampanye baru dan pemantauan iklan — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Tujuan:** Pengelola iklan bisa menyusun kampanye baru lengkap (kampanye, 1–3 ad set, 2–6 iklan). Setelah iklan tayang, agen memantaunya setiap hari: menjalankan perubahan kecil langsung dalam batas yang dijaga kode Difund, dan mengusulkan perubahan besar ke pemilik.

**Arsitektur:**
- `kampanye baru` adalah jenis tugas dan jenis aksi baru. Polanya sama dengan `iklan baru`: rencana dari agen, lalu kartu, lalu Siapkan (PAUSED), lalu Tayangkan.
- Perubahan langsung masuk lewat endpoint agen baru. Semua batas diperiksa di `src/lib/perubahan/` sebelum Difund menulis ke Meta, dan setiap perubahan dicatat di tab `PerubahanAgen`.
- Pemantauan memakai satu endpoint baca (`…/pantau`) yang menyusun angka per kampanye, ad set, dan iklan, ditambah aturan di panduan agen.

**Tech Stack:** Next.js 15 (App Router, server actions), TypeScript strict, zod, Vitest, Google Sheets (TabStore), Meta Graph API (`src/lib/meta/graph.ts`).

**Spec:** `docs/superpowers/specs/2026-12-13-kampanye-dan-pemantauan-iklan-design.md` (disetujui pemilik 2026-12-13). Baca spec ini bersama rencana.

## Global Constraints

- Semua teks untuk pengguna dan semua pesan galat berbahasa Indonesia. Komentar kode mengikuti gaya file sekitarnya.
- Semua tulisan ke Meta dijalankan server Difund dengan `META_ACCESS_TOKEN`. Sesi agen tidak pernah menulis ke Meta sendiri.
- Kampanye baru selalu memakai:
  - objective `OUTCOME_SALES`;
  - anggaran harian di tingkat kampanye;
  - `bid_strategy` `LOWEST_COST_WITHOUT_CAP`;
  - `special_ad_categories` `[]`;
  - status awal `PAUSED`.
- `kampanye baru`:
  - ad set 1–3; iklan 2–6; `kontenTugasId` tidak boleh ganda;
  - `anggaranHarian` minimal Rp 50.000 × jumlah ad set;
  - cta bawaan `LEARN_MORE`.
- Plafon budget: (anggaran harian semua objek ACTIVE program + anggaran baru) × 14 ≤ sisa budget program.
- Perubahan langsung:
  - hanya bila `program.agenUbahLangsung` bernilai true (bawaan false);
  - jeda hanya di level iklan, dan bukan iklan ACTIVE terakhir di ad set;
  - anggaran berubah paling banyak 20%, naik atau turun;
  - objek yang sama boleh diubah anggarannya paling cepat 72 jam sekali;
  - agen tidak pernah menyalakan kembali apa pun secara langsung.
- Batalkan hanya dijalankan bila keadaan Meta sekarang masih sama dengan `sesudah`. Kalau berbeda, tidak ada yang ditulis.
- Setiap teks bebas dari agen (`alasan`, `judul`, `isi`, `ringkasan`) dijaga dengan `memuatDataPribadi`, dan ditolak dengan "Isi tidak boleh memuat email atau nomor telepon".
- Jalur materi video belum dibangun. Penentuan jenis materi dikumpulkan di satu fungsi (`materiIklan`, Task 2) supaya proyek video tinggal menambah cabang.
- Setiap commit diakhiri trailer sesi yang dipakai di repo ini.
- Pemeriksaan per task:
  - `npx vitest run <file tes>`;
  - sebelum commit: `npx tsc --noEmit` dan `npx eslint --quiet src tests`;
  - di task terakhir: `npx vitest run` penuh.

## Review Focus

1. **Siapkan gagal di tengah lalu diklik lagi.** Contohnya, galat di iklan ke-4 dari 6. Klik berikutnya melanjutkan tanpa membuat kampanye, ad set, creative, atau iklan ganda. Uji di Task 4.
2. **Batas 20% tepat di tepinya.** Rp 300.000 → Rp 360.000 diterima, Rp 361.000 ditolak; Rp 240.000 diterima, Rp 239.000 ditolak. Uji di Task 7.
3. **Izin mati, budget kosong, atau iklan bukan milik program.** Perubahan langsung ditolak, dan tidak ada satu pun POST ke Graph API. Uji di Task 7.
4. **Pemilik mengubah anggaran manual di Ads Manager**, lalu menekan Batalkan pada perubahan agen yang lebih lama. Batalkan menolak dan tidak menulis ke Meta. Uji di Task 8.
5. **Pemantauan pagi berikutnya mengirim usulan untuk objek yang sama** saat usulan lama masih menunggu. Responsnya 409. Setelah usulan lama disetujui atau dibatalkan, usulan baru diterima. Uji di Task 9.

---

### Task 1: Pembuatan kampanye dan ad set di Meta

**Files:**
- Create: `src/lib/meta/kampanye.ts`
- Modify: `src/lib/meta/adset.ts`, `src/lib/meta/objek.ts`
- Test: `tests/lib/meta/kampanye.test.ts`, `tests/lib/meta/adset.test.ts`, `tests/lib/meta/objek.test.ts`

**Interfaces:**
- Produces:
  - `susunFormKampanye(a: { nama: string; anggaranHarianMeta: number }): Record<string, string>`
  - `buatKampanyePaused(adAccountId: string, form: Record<string, string>, f?: typeof fetch): Promise<string>`
  - `export type TargetRencana = Pick<AdsetBaru, "umurMin" | "umurMaks" | "gender" | "penempatan">`. `susunTargeting(acuan, a: TargetRencana)` menerima tipe ini; pemanggil lama tetap jalan.
  - `susunFormAdsetDi(acuan: AcuanAdset, a: TargetRencana & { nama: string }, campaignId: string): Record<string, string>`
  - `jumlahAnggaranAktif(kampanye: KampanyeMeta[]): number`

- [ ] **Step 1: Tulis tes yang gagal**

```ts
// kampanye.test.ts
it("form kampanye Sales PAUSED dengan anggaran kampanye dan biaya terendah", () => {
  expect(susunFormKampanye({ nama: "Sedekah Subuh · Uji", anggaranHarianMeta: 300000 })).toEqual({
    name: "Sedekah Subuh · Uji", objective: "OUTCOME_SALES", status: "PAUSED", buying_type: "AUCTION",
    special_ad_categories: "[]", daily_budget: "300000", bid_strategy: "LOWEST_COST_WITHOUT_CAP",
  });
});
it("buatKampanyePaused POST ke act_<akun>/campaigns dan mengembalikan id", /* fetch palsu: cek URL & body, balas {id:"c1"} → "c1" */);
it("buatKampanyePaused melempar MetaApiError bila id tidak ada", /* balas {} */);
// adset.test.ts
it("susunFormAdsetDi memakai campaign_id baru, tanpa daily_budget dan bid_strategy", () => {
  const f = susunFormAdsetDi(acuan /* fixture dengan bid_strategy & targeting geo */, { nama: "A", umurMin: 25, umurMaks: 54, gender: "semua", penempatan: "otomatis" }, "c9");
  expect(f.campaign_id).toBe("c9"); expect(f.status).toBe("PAUSED");
  expect(f).not.toHaveProperty("daily_budget"); expect(f).not.toHaveProperty("bid_strategy");
  expect(JSON.parse(f.promoted_object)).toEqual(acuan.mentah.promoted_object);
});
// objek.test.ts
it("jumlahAnggaranAktif: kampanye ACTIVE ber-CBO dihitung sekali, ad set ACTIVE dihitung bila kampanye tanpa anggaran, PAUSED diabaikan", () => {
  expect(jumlahAnggaranAktif([
    { id:"k1", status:"ACTIVE", anggaranHarian: 300000, adset:[{ status:"ACTIVE", anggaranHarian:null }] },
    { id:"k2", status:"ACTIVE", anggaranHarian: null, adset:[{ status:"ACTIVE", anggaranHarian:50000 }, { status:"PAUSED", anggaranHarian:70000 }] },
    { id:"k3", status:"PAUSED", anggaranHarian: 999000, adset:[] },
  ] as KampanyeMeta[])).toBe(350000);
});
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

```
npx vitest run tests/lib/meta/kampanye.test.ts tests/lib/meta/adset.test.ts tests/lib/meta/objek.test.ts
```

Hasil yang diharapkan: FAIL karena fungsinya belum ada.

- [ ] **Step 3: Implementasi**
  - `buatKampanyePaused` meniru `buatAdsetPaused`.
  - `susunFormAdsetDi` memakai `SALIN_LANGSUNG`, `SALIN_JSON`, dan `susunTargeting` yang sudah ada, tanpa anggaran dan tanpa tawaran.
  - `jumlahAnggaranAktif` mengabaikan `anggaranTotal` (lifetime).

- [ ] **Step 4: Jalankan tes, pastikan lulus, lalu commit**

```
git commit -m "meta: buat kampanye PAUSED dan ad set di kampanye baru"
```

---

### Task 2: Tipe dan skema `kampanye baru`, plus `nyalakan` di jeda

**Files:**
- Modify: `src/lib/aksi/types.ts`, `src/lib/aksi/schema.ts`, `src/lib/tugas/types.ts`
- Modify: setiap tempat yang memetakan `JENIS_TUGAS` atau `JENIS_AKSI` ke label atau warna. Cari dengan `grep -rn "ubah target" src --include=*.ts*`.
- Test: `tests/lib/aksi/schema.test.ts`

**Interfaces:**
- Produces (`src/lib/aksi/types.ts`):

```ts
export const JENIS_AKSI = ["iklan baru", "kampanye baru", "jeda iklan", "ubah anggaran", "ubah target"] as const;
export type AdsetRencana = { nama: string; umurMin: number; umurMaks: number; gender: GenderAdset; penempatan: Penempatan };
export type IklanRencana = { kontenTugasId: string; versi: number; namaIklan: string; cta: CtaMeta };
export type RincianKampanyeBaru = {
  kampanye: { nama: string; anggaranHarian: number; acuanAdsetId: string; alasan: string };
  adset: AdsetRencana[];
  iklan: IklanRencana[];
  urlTujuan: string;
};
export type RincianJeda = { level: Level; targetId: string; alasan: string; nyalakan?: boolean };
/** Materi per kontenTugasId; iklan per `${indeksAdset}:${kontenTugasId}`. */
export type MetaIds = { /* yang lama */ kampanyeId?: string; adsetIds?: string[];
  materi?: Record<string, { hashFeed?: string; hashStory?: string; creativeId?: string; cta?: CtaMeta }>;
  iklanIds?: Record<string, string> };
export function materiIklan(jenis: JenisTugas): "gambar" | "video" | null; // "konten gambar" → "gambar", lainnya null
```

  - `jenisRincian`: rincian yang punya `"kampanye"` → `"kampanye baru"`.
  - `JENIS_TUGAS` ditambah `"kampanye baru"`.
- Produces (`schema.ts`): `parseAksiAgen("kampanye baru", raw)`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
const sah = { kampanye: { nama: "SS · Uji", anggaranHarian: 300000, acuanAdsetId: "1203", alasan: "CPR Rp24.800" },
  adset: [{ nama: "SS · Luas", umurMin: 25, umurMaks: 54 }],
  iklan: [{ kontenTugasId: "tgs_a", versi: 2, namaIklan: "SS · A · v2" }, { kontenTugasId: "tgs_b", versi: 1, namaIklan: "SS · B · v1" }] };
it("kampanye baru sah; bawaan gender semua, penempatan otomatis, cta LEARN_MORE, urlTujuan ''", ...);
it.each([
  [{ ...sah, adset: [] }, "Minimal 1 ad set"],
  [{ ...sah, adset: Array(4).fill(sah.adset[0]) }, "Maksimal 3 ad set"],
  [{ ...sah, iklan: [sah.iklan[0]] }, "Minimal 2 iklan"],
  [{ ...sah, iklan: Array(7).fill(sah.iklan[0]) }, "Maksimal 6 iklan"],
  [{ ...sah, iklan: [sah.iklan[0], sah.iklan[0]] }, "Konten iklan tidak boleh ganda"],
  [{ ...sah, kampanye: { ...sah.kampanye, anggaranHarian: 99000 }, adset: [sah.adset[0], sah.adset[0]] }, "Anggaran harian kampanye minimal Rp 50.000 per ad set"],
  [{ ...sah, kampanye: { ...sah.kampanye, alasan: "hubungi 081234567890" } }, "Isi tidak boleh memuat email atau nomor telepon"],
])("menolak %#", (raw, pesan) => expect(parseAksiAgen("kampanye baru", raw)).toEqual({ ok: false, error: pesan }));
it("jeda menerima nyalakan: true; bawaan false", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi**
  - Skema memakai ulang `wajib`, `idTeks`, `umur`, `gender`, `penempatan`.
  - Teks yang dijaga dari data pribadi: nama kampanye, alasan, nama ad set, dan nama iklan.
  - Perbaiki semua `switch` atau `Record` yang menjadi tidak lengkap karena jenis baru, sampai `npx tsc --noEmit` bersih.
  - Untuk sementara, `kampanye baru` di `validasiAksi`, `susunKartuMeta`, dan `jalankanAksi` boleh melempar "Belum didukung". Task 3–5 menggantinya.

- [ ] **Step 4: Tes lulus, tsc bersih, lalu commit**

```
git commit -m "aksi: tipe dan skema kampanye baru"
```

---

### Task 3: Validasi `kampanye baru` dan dependensi sisa budget

**Files:**
- Modify: `src/lib/aksi/validasi.ts`, `src/lib/program/budget.ts`, `src/lib/aksi/kartu.ts` (pakai helper baru), `src/app/api/agen/tugas/[id]/aksi/route.ts`, `src/app/(admin)/tugas/aksi-actions.ts`, dan halaman yang membuat `DepsKartu`.
- Test: `tests/lib/aksi/validasi.test.ts`, `tests/lib/program/budget.test.ts`

**Interfaces:**
- Produces:
  - `sisaBudgetDari(gw: SheetsGateway): (p: Program) => Promise<number | null>` di `budget.ts`, memakai `bacaBiayaSejak` dan `hitungBudget`.
  - `DepsValidasi` mendapat field `sisaBudget: (p: Program) => Promise<number | null>`.
  - `DepsMeta` di `jalankan.ts` juga mendapat field ini. Setiap pembuat deps mengisinya dengan `sisaBudgetDari(<sheets gateway>)`.
- Produces (`validasi.ts`): `periksaKonten(d, program, kontenTugasId, versi): Promise<void>`. Fungsi ini diekstrak dari `validasiIklanBaru`, dipakai oleh dua jenis aksi, dan memakai `materiIklan`. Jenis `"video"` dilempar dengan "Konten video belum didukung".

- [ ] **Step 1: Tulis tes yang gagal** di `validasi.test.ts`, memakai fetch palsu dan repo palsu yang sudah ada di file itu.

```ts
it("kampanye baru sah: konten disetujui versi terbaru, acuan Sales milik program, plafon cukup", ...);
it("menolak acuan dari kampanye bukan milik program", ... "Ad set acuan bukan milik program ini");
it("menolak acuan dari kampanye non-Sales", ... "Ad set acuan harus dari kampanye Sales (OUTCOME_SALES)");
it("menolak konten belum disetujui / versi lama (pesan sama dengan iklan baru)", ...);
it("menolak bila budget program belum diisi", ... "Isi budget iklan program dulu");
it("menolak bila (aktif + baru) × 14 > sisa; pesan menyebut angka", async () => {
  // aktif Rp350.000, baru Rp300.000, sisa Rp9.000.000 → 650.000×14 = 9.100.000 > 9.000.000
  await expect(...).rejects.toThrow("Anggaran melewati sisa budget program: (Rp350.000 aktif + Rp300.000 baru) × 14 hari = Rp9.100.000, sisa Rp9.000.000");
});
```

  Format rupiah mengikuti `rupiah()` di `src/lib/format.ts`. Sesuaikan string harapan dengan keluaran fungsi itu.

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi `validasiKampanyeBaru(d, program, kampanye, r)`**
  - Panggil `periksaKonten` untuk setiap iklan.
  - Wajib ada `metaPageId`, lalu `periksaUrl`.
  - Untuk acuan: `bacaAcuanAdset`, `milikProgram`, lalu objective.
  - Untuk plafon: `jumlahAnggaranAktif(await bacaKampanyeProgram(akun, [...kampanye]))` dan `d.sisaBudget(program)`.
  - Kembalikan rincian dengan `urlTujuan` yang sudah diisi, seperti `iklan baru`.

- [ ] **Step 4: Tes lulus, tsc bersih (semua pembuat deps sudah mengisi `sisaBudget`), lalu commit**

```
git commit -m "aksi: validasi kampanye baru dan plafon 14 hari"
```

---

### Task 4: Siapkan, Tayangkan, dan Arsipkan `kampanye baru`

**Files:**
- Create: `src/lib/aksi/eksekusi.ts`. Pindahkan ke sini dari `jalankan.ts`:
  - `Konteks`, `muat`, `kunci`, `catatGagal`, `setujuiTugas`, `eksekusi`;
  - `bolehMulai`, `kunciAktif`, `saranIzin`, `ctaDitolak`, `LABEL_CTA`.
  
  `jalankan.ts` tetap mengekspor ulang `kunciAktif` dan tipe-tipe deps.
- Create: `src/lib/aksi/kampanye.ts`
- Modify: `src/lib/aksi/jalankan.ts`:
  - `siapkanIklan` dan `tayangkanIklan` meneruskan ke fungsi kampanye bila `aksi.jenis === "kampanye baru"`;
  - `arsipkanBilaPerlu` ikut mengarsipkan `meta.kampanyeId`.
- Modify: `src/lib/config/repo.ts`: tambah `tambahKampanye(programId: string, k: { metaCampaignId: string; nama: string }): Promise<void>` yang idempoten, dan `hapusKampanye(programId: string, metaCampaignId: string): Promise<void>`. Keduanya memakai `listKampanye` dan `setKampanye`.
- Test: `tests/lib/aksi/kampanye.test.ts`, `tests/lib/config/repo.test.ts`

**Interfaces:**
- Consumes: Task 1, Task 2 (`MetaIds.kampanyeId/adsetIds/materi/iklanIds`), Task 3.
- Produces:
  - `siapkanKampanye(d: DepsJalankan, k: Konteks): Promise<AksiMeta>`
  - `tayangkanKampanye(d: DepsMeta, k: Konteks): Promise<AksiMeta>`
  - `pilihGambar(baris: Konten[]): { feed?: Konten; story?: Konten }`, diekstrak dari `siapkanIklan`. Aturannya: feed memakai 1080x1350 lalu 1080x1080; story memakai 1080x1920.

- [ ] **Step 1: Tulis tes yang gagal**, dengan fetch palsu yang mencatat setiap POST.

```ts
it("siapkan membuat 1 kampanye, N ad set, materi per konten, N×M iklan PAUSED lalu status disiapkan", ...);
it("urutan POST: campaigns → adsets → adimages/adcreatives → ads", ...);
it("ID disimpan segera: gagal di iklan ke-4, klik lagi tidak membuat ulang kampanye/ad set/creative/3 iklan pertama", ...); // Review Focus 1
it("CTA ditolak (100/1885396) → creative konten itu dibuat ulang LEARN_MORE, iklan dicoba sekali lagi", ...);
it("setelah semua objek ada, kampanye dicatat di tab Kampanye program sekali (klik ulang tidak menambah)", ...);
it("tayangkan: ACTIVE untuk semua iklan, lalu ad set, lalu kampanye terakhir; tugas disetujui", ...);
it("tayangkan menolak 'Siapkan kampanye di Meta dulu' bila ada ID yang belum terbentuk", ...);
it("arsip sebelum revisi: kampanye ARCHIVED dan dihapus dari tab Kampanye", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi** mengikuti pola `siapkanIklan`:
  - **Kunci dan langkah:** kunci dulu; setiap langkah diberi `langkah` supaya pesan galat menyebut langkahnya.
  - **Simpan ID:** setiap ID disimpan dengan `simpan({ meta })` begitu terbentuk.
  - **Nama:**
    - nama creative `Difund <tugasId> <kontenTugasId> v<versi>`;
    - nama iklan `<namaIklan>` bila hanya ada satu ad set, atau `<namaIklan> · <nama ad set>` bila lebih (potong di 200 karakter).
  - **Pesan selesai Tayangkan:** `Kampanye ditayangkan: <n> ad set, <m> iklan (kampanye ID <id>)`.
  - **Pesan disiapkan:** mencatat konten yang tombolnya diganti ke LEARN_MORE, seperti `iklan baru`.

- [ ] **Step 4: Semua tes `tests/lib/aksi` lulus (tes lama tidak berubah), lalu commit**

```
git commit -m "aksi: siapkan dan tayangkan kampanye baru"
```

---

### Task 5: Kartu `kampanye baru`

**Files:**
- Modify: `src/lib/aksi/kartu.ts`, `src/components/tugas/KartuMeta.tsx`
- Test: `tests/lib/aksi/kartu.test.ts`

**Interfaces:**
- Produces: varian `KartuMetaIsi` berikut:

```ts
{ jenis: "kampanye baru"; aksi: AksiMeta | null;
  acuan: { nama: string; kampanye: string } | null;
  mataUang: string; sisaBudgetProgram: number | null; anggaranAktif: number | null;
  adset: AdsetRencana[];
  iklan: { rencana: IklanRencana; judulTugas: string; pratinjau: { feed?: string; story?: string } }[];
  page: string; instagram: string; url: string; galat: string[] }
```

- [ ] **Step 1: Tulis tes yang gagal.**
  - Kartu berisi acuan, anggaran aktif, sisa budget, tiap ad set, dan pratinjau tiap konten.
  - Fail-soft: bila Meta gagal dibaca, galat masuk ke `galat` dan tidak dilempar.
  - Tanpa aksi, Meta tidak dipanggil.

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi data**
  - Pratinjau memakai cara yang sama dengan `kartuIklanBaru` (paket versi dan tautan bertanda), per konten.
  - Perkiraan 14 hari: `(anggaranAktif + rincian.kampanye.anggaranHarian) × 14` dibandingkan dengan sisa budget.

- [ ] **Step 4: Implementasi tampilan di `KartuMeta.tsx`**
  - **Bagian Kampanye:** nama, anggaran harian, "Perkiraan 14 hari Rp X dari sisa budget Rp Y", dan alasan.
  - **Bagian Ad set:** tiap ad set dengan umur, gender, dan penempatan.
  - **Bagian Iklan:** grid pratinjau dengan nama iklan dan judul tugas konten.
  - **Tombol:** sama dengan `iklan baru`, memakai server action `siapkanDiMeta` dan `tayangkan` yang sudah meneruskan menurut jenis (Task 4).
  - Jalankan aplikasinya dan lihat kartu dengan data contoh. Pakai skill `run` bila perlu.

- [ ] **Step 5: Tes lulus, tsc dan eslint bersih, lalu commit**

```
git commit -m "kartu: kampanye baru"
```

---

### Task 6: Sakelar program dan catatan `PerubahanAgen`

**Files:**
- Modify:
  - `src/lib/config/types.ts`: `Program.agenUbahLangsung: boolean`;
  - `src/lib/config/repo.ts`: kolom `agen_ubah_langsung` ditambah di akhir `PROGRAM_HEADER`, di-parse dengan `parseAktif`, ditulis `"TRUE"`/`"FALSE"`;
  - form atau aksi Pengaturan program dan `src/components/ProgramForm.tsx`.
- Create: `src/lib/perubahan/types.ts`, `src/lib/perubahan/repo.ts`
- Modify: `src/lib/tugas/createRepo.ts`, supaya mengembalikan `perubahan: PerubahanRepo` (di spreadsheet konfigurasi).
- Test: `tests/lib/config/repo.test.ts`, `tests/lib/perubahan/repo.test.ts`

**Interfaces:**
- Produces:

```ts
export type PerubahanAgen = { id: string; programId: string; waktu: string; jenis: "jeda" | "anggaran";
  level: "campaign" | "adset" | "ad"; targetId: string; namaTarget: string;
  sebelum: string; sesudah: string; alasan: string; status: "berhasil" | "gagal" | "dibatalkan"; pesan: string };
export const PERUBAHAN_TAB = "PerubahanAgen";
export const PERUBAHAN_HEADER = ["id","program_id","waktu","jenis","level","target_id","nama_target","sebelum","sesudah","alasan","status","pesan"];
class PerubahanRepo {
  constructor(gw: SheetsGateway, spreadsheetId: string, now?: () => Date, newId?: () => string /* "prb_"+hex8 */);
  list(f?: { programId?: string; sejak?: string /* ISO, waktu >= sejak */ }): Promise<PerubahanAgen[]>; // terbaru dulu
  get(id: string): Promise<PerubahanAgen | null>;
  tambah(p: Omit<PerubahanAgen, "id" | "waktu">): Promise<PerubahanAgen>;
  ubah(id: string, patch: Partial<Pick<PerubahanAgen, "status" | "pesan">>): Promise<PerubahanAgen | null>;
}
```

  - `sebelum` dan `sesudah`: untuk jeda berisi `"ACTIVE"` atau `"PAUSED"`; untuk anggaran berisi angka rupiah dalam bentuk teks.

- [ ] **Step 1: Tulis tes yang gagal.**
  - Sakelar terbaca: true untuk `TRUE`/`ya`/`1`; baris lama tanpa kolom ini → false. Sakelar juga tersimpan.
  - Pada repo, uji `tambah`, `list` (filter program dan sejak, urut terbaru), `ubah`, dan baris rusak yang dilewati.

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi**
  - Repo memakai `TabStore`, meniru `AksiRepo`.
  - Teks di form Pengaturan:
    - label: "Agen boleh mengubah iklan langsung";
    - bantuan: "Agen boleh menjeda iklan yang kalah dan mengubah anggaran harian sampai 20% tanpa menunggu persetujuan. Semua perubahan tercatat dan bisa dibatalkan."

- [ ] **Step 4: Tes lulus, lalu commit**

```
git commit -m "program: sakelar perubahan langsung dan tab PerubahanAgen"
```

---

### Task 7: Batas dan eksekusi perubahan langsung, plus endpoint

**Files:**
- Create: `src/lib/perubahan/jalankan.ts`, `src/app/api/agen/program/[id]/perubahan/route.ts`
- Test: `tests/lib/perubahan/jalankan.test.ts`, `tests/api/agen-perubahan.test.ts`

**Interfaces:**
- Consumes: Task 1 (`jumlahAnggaranAktif`), Task 3 (`sisaBudgetDari`), Task 6.
- Produces:

```ts
export class PerubahanDitolak extends Error { constructor(message: string, readonly status: 400 | 403 | 409) }
export type PermintaanPerubahan =
  | { jenis: "jeda"; adId: string; alasan: string }
  | { jenis: "anggaran"; level: "campaign" | "adset"; targetId: string; anggaranHarianBaru: number; alasan: string };
export type DepsPerubahan = { config: ConfigRepo; perubahan: PerubahanRepo; aksi: AksiRepo;
  sisaBudget: (p: Program) => Promise<number | null>; fetchImpl: typeof fetch; now: () => Date };
export function parsePermintaanPerubahan(raw: unknown): { ok: true; data: PermintaanPerubahan } | { ok: false; error: string };
export async function jalankanPerubahan(d: DepsPerubahan, program: Program, p: PermintaanPerubahan): Promise<PerubahanAgen>;
```

  - `AksiRepo` mendapat `list(f?: { programId?: string }): Promise<AksiMeta[]>`.

**Aturan dan pesan** (dari spec 5.1). Semua pemeriksaan dilakukan sebelum ada POST ke Graph.

1. **Izin mati** → 403 "Agen belum diizinkan mengubah iklan program ini secara langsung. Kirim usulan lewat POST /api/agen/program/<id>/usulan".
2. **Jeda:**
   - Baca iklan (`campaign_id,adset_id,name,effective_status`).
   - Kampanye bukan milik program → 403 "Iklan ini bukan milik program".
   - Iklan bukan ACTIVE → 409 "Iklan tidak sedang aktif".
   - Hitung iklan ACTIVE di ad set yang sama (`<adset_id>/ads?fields=effective_status`, `getAll`). Bila ≤ 1 → 403 "Ini iklan aktif terakhir di ad set; kirim usulan jeda iklan untuk ad set".
   - Tulis `ubahStatus(adId, "PAUSED")`.
3. **Anggaran:**
   - Cari `tempatAnggaran`. `AnggaranTidakDidukung` → 400 dengan pesannya.
   - Cek kepemilikan dan status dengan `kampanyeDari(tempat.level, tempat.id)`:
     - bukan milik program → 403 "Anggaran ini bukan milik program";
     - bukan ACTIVE → 409 "<nama> tidak sedang aktif".
   - Hitung `maks = floor(sekarang × 1,2 / 1000) × 1000` dan `min = ceil(sekarang × 0,8 / 1000) × 1000`.
     - Baru sama dengan sekarang → 400 "Anggaran baru sama dengan sekarang".
     - Di luar [min, maks] → 403 "Perubahan anggaran lebih dari 20% (Rp a → Rp b): kirim usulan ubah anggaran".
   - **Batas 72 jam** → 409 "Anggaran <nama> sudah diubah dalam 72 jam terakhir; boleh lagi setelah <dd MMM HH.mm WIB>". Berlaku bila ada salah satu dari:
     - `PerubahanAgen` berhasil berjenis anggaran dengan `targetId === tempat.id` dalam 72 jam;
     - `AksiMeta` `ubah anggaran` berstatus `selesai` dengan `diubah` dalam 72 jam, dan `rincian.targetId` sama dengan `tempat.id` atau target aslinya.
   - **Bila naik:**
     - `sisa` null → 403 "Isi budget iklan program dulu sebelum agen boleh menaikkan anggaran";
     - `(aktif − sekarang + baru) × 14 > sisa` → 403 "Anggaran melewati sisa budget program: …", dengan format seperti Task 3.
   - Tulis `ubahAnggaranHarian(tempat.id, keSatuanMeta(baru, mataUang))`.
4. **Pencatatan:**
   - Bila lolos dan berhasil: `perubahan.tambah({ status: "berhasil" })`, ditambah satu entri `Log` (jenis `meta`, status `berhasil`, pesan `Agen: <ringkas>`).
   - Bila tulisan Meta gagal: catat `status: "gagal"` dengan `safeMessage`, lalu lempar lagi.
5. **Route:**
   - POST: `agentGuard`, `bacaBodyJson`, parse, program 404, `PerubahanDitolak` → status miliknya, `MetaApiError` → 502 "Meta: …", berhasil → 201 `{ perubahan }`.
   - GET `?sejak=yyyy-mm-dd` → `{ perubahan: [...] }`.

- [ ] **Step 1: Tulis tes yang gagal.** Satu tes per aturan di atas, dengan pesannya persis.
  - Boundary (Review Focus 2): Rp 300.000 → 360.000 diterima; → 361.000 ditolak; → 240.000 diterima; → 239.000 ditolak.
  - Penolakan karena izin, budget, atau kepemilikan (Review Focus 3): fetch palsu memastikan tidak ada request bermetode POST.
  - Route: 401 tanpa token, 201, 403, 409, 502.

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi** sesuai aturan di atas.

- [ ] **Step 4: Tes lulus, lalu commit**

```
git commit -m "agen: perubahan langsung dengan batas di Difund"
```

---

### Task 8: Batalkan dan tampilan "Perubahan oleh agen"

**Files:**
- Create: `src/lib/perubahan/batalkan.ts`, `src/app/(admin)/perubahan-actions.ts`, `src/components/PerubahanAgen.tsx`
- Modify: `src/app/(admin)/page.tsx` (beranda, semua program) dan `src/app/(admin)/iklan/page.tsx` (program yang dipilih)
- Test: `tests/lib/perubahan/batalkan.test.ts`

**Interfaces:**
- Produces:
  - `batalkanPerubahan(d: DepsPerubahan, id: string): Promise<PerubahanAgen>`. Lempar `AlurTidakBoleh` untuk penolakan.
  - Server action `batalkanPerubahanAgen(id: string): Promise<ActionResult>`, hanya untuk pemilik. Polanya sama dengan `eksekusiPemilik`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("batalkan jeda: iklan masih PAUSED → ACTIVE, status dibatalkan, pesan 'Dibatalkan pemilik', satu entri Log", ...);
it("batalkan anggaran: harian sekarang == sesudah → kembali ke sebelum", ...);
it("keadaan sudah berubah (anggaran Meta ≠ sesudah) → 'Keadaan iklan sudah berubah sejak perubahan ini; tidak ada yang diubah', tanpa POST", ...); // Review Focus 4
it("status bukan berhasil → 'Perubahan ini tidak bisa dibatalkan'", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi**
  - Batalkan tidak terkena batas 72 jam.
  - Komponen menampilkan 14 hari terakhir: waktu WIB, target, `sebelum → sesudah` (anggaran diformat `rupiah`), dan alasan.
  - Baris `berhasil` punya tombol Batalkan; baris lain menampilkan statusnya.

- [ ] **Step 4: Tes lulus. Lihat tampilannya di aplikasi dengan data contoh, lalu commit**

```
git commit -m "perubahan agen: tampilan dan batalkan"
```

---

### Task 9: Usulan aksi dari pemantauan

**Files:**
- Create: `src/app/api/agen/program/[id]/usulan/route.ts`, `src/lib/aksi/usulan.ts`
- Modify:
  - `src/lib/aksi/jalankan.ts`: `jeda iklan` dengan `nyalakan` → `ubahStatus(…, "ACTIVE")`, catatan "Dinyalakan: <nama>";
  - `src/lib/aksi/kartu.ts` dan `KartuMeta.tsx`: label "Nyalakan kembali";
  - `src/components/tugas/TugasView.tsx`: tugas Meta tanpa `keputusanId` dan tanpa `indukId` diberi label "Dari pemantauan iklan";
  - `src/components/tugas/KeputusanView.tsx`: keputusan dengan `rapatId` berawalan `pemantauan-` diberi label "Dari pemantauan iklan", bukan tautan rapat.
- Test: `tests/lib/aksi/usulan.test.ts`, `tests/api/agen-usulan.test.ts`, `tests/lib/aksi/jalankan.test.ts`

**Interfaces:**
- Produces:
  - `targetKunci(r: AksiMeta["rincian"]): string | null`: jeda dan anggaran memakai `targetId`; target memakai `adsetId`; lainnya null.
  - `buatUsulan(d: DepsValidasi & { repos: Repos & { aksi: AksiRepo } }, program: Program, input: { jenis: "jeda iklan" | "ubah anggaran" | "ubah target"; judul: string; isi: string; aksi: unknown }): Promise<{ tugas: Tugas; aksi: AksiMeta }>`

**Langkah di `buatUsulan`:**
1. `parseAksiAgen`. Gagal → 400.
2. Cegah dobel:
   - cari tugas program yang `jenisMeta`, berstatus bukan `disetujui` atau `dibatalkan`, dan aksinya punya `targetKunci` yang sama;
   - bila ada, lempar 409 "Usulan untuk objek ini masih menunggu (<id tugas>)".
3. `validasiAksi` memakai tugas sementara `{ jenis, programId }`.
4. `createMany`: tugas dengan `keputusanId ""`, `indukId ""`, `peran "pengelola iklan"`, `status "menunggu persetujuan"`, dan `hasil` diisi alasan rincian.
5. `aksi.simpanRencana`, lalu riwayat tugas baru dengan pelaku `pengelola iklan`.

**Route:** body `{ jenis, judul (≤160), isi (≤2000, opsional), aksi }`, dengan penjaga data pribadi. Berhasil → 201 `{ tugas, aksi }`.

- [ ] **Step 1: Tulis tes yang gagal.**
  - Usulan sah langsung `menunggu persetujuan` dengan aksi `rencana`.
  - Usulan dobel → 409. Setelah tugas lama `disetujui` → diterima (Review Focus 5).
  - Validasi gagal → 400, tanpa tugas dibuat.
  - `jalankanAksi` dengan `nyalakan` → POST `status=ACTIVE`.
  - Halaman detail tugas tanpa keputusan tetap tampil. Bila pembacanya melempar, tambahkan tes untuk itu.

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi** sesuai langkah di atas.

- [ ] **Step 4: Tes lulus, lalu commit**

```
git commit -m "agen: usulan aksi dari pemantauan"
```

---

### Task 10: Data pemantauan

**Files:**
- Create: `src/lib/meta/pantau.ts`, `src/lib/pantau/susun.ts`, `src/app/api/agen/program/[id]/pantau/route.ts`
- Modify:
  - `src/lib/config/types.ts`: `LogEntry.jenis` ditambah `"pantau"`. Pastikan tampilan log di beranda menerimanya, dengan label "Pemantauan".
  - `src/lib/program/budget.ts`: `bacaHariSejak(gw, spreadsheetId, mulai): Promise<DayData[]>`. `bacaBiayaSejak` memakainya.
- Test: `tests/lib/meta/pantau.test.ts`, `tests/lib/pantau/susun.test.ts`, `tests/api/agen-pantau.test.ts`

**Interfaces:**
- Produces:

```ts
// meta/pantau.ts — insights level ad
export type AngkaIklan = { adId: string; adsetId: string; campaignId: string; belanja: number; hasil: number;
  impressions: number; linkClicks: number; frekuensi: number; kualitas: string };
export async function fetchAngkaIklan(args: { adAccountId: string; campaignIds: string[]; resultActionType: string;
  periode: { since: ISODate; until: ISODate } | "maksimum" }, f?: typeof fetch): Promise<AngkaIklan[]>;
export async function fetchStrukturIklan(campaignIds: string[], f?: typeof fetch): Promise<StrukturKampanye[]>;
// pantau/susun.ts
export type Metrik = { belanja: number; hasil: number; cpr: number | null; ctr: number | null; frekuensi: number | null; kualitas: string };
export type Angka = { h3: Metrik; h7: Metrik; h7Sebelum: Metrik; sejakDibuat: Metrik };
export type Perubahan = { waktu: string; ringkas: string } | null;
export type DataPantau = {
  program: { id: string; nama: string; agenUbahLangsung: boolean; sisaBudget: number | null; targetCpr: number | null; terakhirDipantau: string | null };
  pelacakan: { hasilMeta3: number; hasilMeta7: number; transaksi3: number; transaksi7: number };
  kampanye: { id: string; nama: string; status: string; dibuat: string; anggaranHarian: number | null; angka: Angka; perubahanTerakhir: Perubahan;
    adset: { id: string; nama: string; status: string; dibuat: string; anggaranHarian: number | null; angka: Angka; perubahanTerakhir: Perubahan;
      iklan: { id: string; nama: string; status: string; dibuat: string; kontenTugasId: string; angka: Angka; perubahanTerakhir: Perubahan }[] }[] }[];
};
export async function susunPantau(d: DepsPantau, program: Program): Promise<DataPantau>;
```

**Aturan:**
- **Jendela waktu:** semua berakhir kemarin (`yesterdayJakarta`):
  - `h3` = 3 hari;
  - `h7` = 7 hari;
  - `h7Sebelum` = 7 hari sebelum `h7`;
  - `sejakDibuat` = `"maksimum"`;
  - `targetCpr` = belanja ÷ hasil 30 hari (null bila hasil 0).
- **Rumus metrik:**
  - `cpr` = belanja ÷ hasil, null bila hasil 0;
  - `ctr` = klik tautan ÷ impresi;
  - `frekuensi` dan `kualitas` hanya di level iklan; di level ad set dan kampanye bernilai `null` dan `""`.
- **Isi `kampanye`:** hanya kampanye program yang ACTIVE.
- **Sumber data lain:**
  - `kontenTugasId` dari `AksiRepo.list`: `meta.adId` untuk iklan baru, `meta.iklanIds` untuk kampanye baru;
  - `perubahanTerakhir` = yang terbaru dari `PerubahanAgen` berhasil dan `AksiMeta` selesai untuk ID itu;
  - `transaksi` diambil dari `bacaHariSejak`;
  - `terakhirDipantau` = entri `Log` `pantau` terbaru program itu.
- **Route:**
  - GET → 200 `DataPantau`; 502 bila Meta gagal.
  - POST `{ ringkasan (1–2000) }` → `appendLog({ jenis: "pantau", status: "berhasil", tanggalMulai: hari ini WIB, tanggalSelesai: hari ini WIB, pesan: ringkasan })` → 201 `{ terakhirDipantau }`.

- [ ] **Step 1: Tulis tes yang gagal.**
  - Agregasi iklan ke ad set ke kampanye.
  - CPR null saat hasil 0.
  - Kampanye PAUSED tidak ikut.
  - `kontenTugasId` terpetakan.
  - `terakhirDipantau` terbaca setelah POST.
  - Route: 401, 404, 502.

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Implementasi.** Panggilan insights: satu per jendela untuk seluruh kampanye program, dengan filter `campaignFilter`.

- [ ] **Step 4: Tes lulus, lalu commit**

```
git commit -m "agen: data pemantauan iklan"
```

---

### Task 11: Panduan agen

**Files:**
- Modify: `src/lib/agen/panduan.ts`
- Test: `tests/lib/agen/panduan.test.ts`

**Isi yang ditulis (dari spec):**
- **"Peranmu":** pengelola iklan juga memantau, dan boleh menjalankan perubahan kecil langsung lewat Difund. Kalimat "Agen tidak pernah mengubah Meta" diganti aturan spec 5.1.
- **Daftar endpoint:** `…/perubahan` (POST, GET), `…/usulan` (POST), dan `…/pantau` (GET, POST), dengan bentuk body dan kode galat.
- **Jenis tugas:** `kampanye baru` ditambahkan.
- **Bagian "Mengerjakan tugas":** buat beberapa sub-tugas `konten gambar` (satu per varian copy), lalu `kampanye baru`. Kerjakan setelah minimal dua konten disetujui.
- **Bagian baru "Kampanye baru":** isi spec 4.4 dan contoh body 4.2.
- **Bagian baru "Memantau iklan":** isi spec 6.1, 6.3 (semua angka), 6.4 (usulan dan keputusan `pemantauan-<tanggal>` dengan `rapatJudul` "Pemantauan iklan <tanggal>"), dan 6.5.
- **Urutan Pekerja:** Memproses rapat, Mengerjakan tugas, Merge tugas web yang disetujui, Memantau iklan, Akhir sesi.
- **Akhir sesi:** bagian "Pemantauan iklan".

- [ ] **Step 1: Tulis tes yang gagal.** Panduan harus memuat:
  - "Memantau iklan" dan "Kampanye baru";
  - "POST /api/agen/program/<id>/perubahan", "POST /api/agen/program/<id>/usulan", "GET /api/agen/program/<id>/pantau";
  - "iklan aktif terakhir", "20%", "72 jam", "1,5×", "0,8×", "1,2×", "3,5";
  - "Jangan pernah menyalakan kembali";
  - urutan Pekerja yang baru.
  
  Panduan **tidak** boleh lagi memuat "Agen tidak pernah mengubah Meta".

- [ ] **Step 2: Jalankan dan pastikan gagal.**

- [ ] **Step 3: Tulis panduannya.**

- [ ] **Step 4: Jalankan `npx vitest run` penuh, `npx tsc --noEmit`, dan `npx eslint --quiet src tests`. Semuanya harus bersih, lalu commit**

```
git commit -m "panduan: kampanye baru dan pemantauan iklan"
```
