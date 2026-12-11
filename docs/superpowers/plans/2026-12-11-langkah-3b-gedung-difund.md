# Langkah 3b: Gedung Difund (Ruang kerja) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Halaman baru **Ruang kerja** menampilkan potongan gedung tiga lantai bergaya 3D. Di dalamnya karakter agen dan pemilik berpindah ruang sesuai status laporan, keputusan, dan tugas dari langkah 2 dan 3a. Pemilik bisa melihat dalam sekali pandang siapa mengerjakan apa dan apa yang menunggu dirinya.

**Architecture:**
- Halaman ini hanya membaca, tanpa API baru dan tanpa server action.
- Satu fungsi murni `susunGedung` di `src/lib/gedung/susun.ts` mengubah data laporan, keputusan, tugas, dan riwayat menjadi keadaan gedung:
  - ruang dan gelembung tiap agen;
  - kolom papan;
  - meja kamu;
  - label lantai;
  - aktivitas terbaru.
- Tampilan memakai CSS 3D (`perspective` + `preserve-3d`) dan karakter SVG, dipindahkan dari mockup `docs/superpowers/specs/aset/gedung-difund-3d.html`.
- Panggung berukuran tetap 1440×960 yang diskalakan ke lebar kontainer.
- Halaman server merender data. Komponen klien kecil memanggil `router.refresh()` tiap 30 detik selama tab terlihat. Karakter berpindah dengan transisi CSS.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript strict, Tailwind v4, Vitest. Tanpa dependensi baru.

**Spec:** `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md`, bagian 6.8 "Gedung Difund (visual timeline)" dan 8 langkah 3. Acuan visual: `docs/superpowers/specs/aset/gedung-difund-3d.png` dan `.html`. Data yang dibaca berasal dari langkah 2 (`src/lib/laporan/`) dan 3a (`src/lib/tugas/`).

**Penyimpangan dari spec. [keputusan pembuat rencana]**
1. **Agen duduk di meja juga saat tugasnya `antre` atau `revisi`, tidak hanya `dikerjakan`.** Sesi pekerja hanya jalan sekitar satu menit, tiga kali sehari. Jadi status `dikerjakan` hampir tidak pernah terlihat, dan gedung akan selalu kosong. Gelembungnya membedakan ketiga status itu, dan untuk antre atau revisi menyebut putaran berikutnya.
2. **Papan di ruang rapat menampilkan paling banyak 2 catatan per kolom, ditambah jumlahnya.** Di ukuran panggung, kartu penuh tidak terbaca. Papan lengkap yang bisa diklik ada di bawah gedung, dan papan kecil menautkan ke sana.
3. **Kolom Tayang kosong sampai langkah 5**, karena status Meta belum ada. Pengelola iklan berada di garasi hanya saat punya tugas aktif. Kalau tidak, ia di balkon.
4. **Tugas induk `umum` yang aktif masuk kolom Brief.** Spec tidak menyebut `umum`, karena jenis itu ditambahkan di 3a. Kolom Brief adalah tahap perencanaan sebelum produksi.
5. **Agen di balkon hanya memakai label nama.** Gelembungnya muncul saat kursor diarahkan atau saat difokus. Enam gelembung di balkon akan saling menutup. Agen yang bekerja dan pemilik selalu bergelembung.
6. **"Timeline di bawah gedung" berupa daftar Aktivitas terbaru**: 12 entri Riwayat terakhir dari semua keputusan. Tiap entri menautkan ke detail tugas atau keputusan, dan timeline per keputusan sudah ada di halaman detail keputusan (3a).

## Global Constraints

- Semua teks antarmuka berbahasa Indonesia. Waktu tampil dalam WIB, lewat `waktuLabel` (`src/lib/laporan/tampil.ts`).
- Tanpa dependensi baru. Tanpa mesin 3D atau game engine. Sudut pandang tetap: tidak bisa diputar atau di-zoom.
- Halaman ini hanya membaca: tanpa API baru, tanpa server action, tanpa menulis ke Sheets.
- Semua teks data (judul tugas, teks keputusan, judul laporan) dirender sebagai teks React. Tanpa `dangerouslySetInnerHTML`.
- **Nilai tetap:**

  | Nama | Nilai |
  |---|---|
  | Rute | `/ruang-kerja`, judul halaman "Ruang kerja", intro "Siapa sedang mengerjakan apa, dan apa yang menunggu kamu." |
  | Sidebar | "Ruang kerja", ikon `Building2` (lucide), di MAIN setelah "Tugas & rapat" |
  | Interval segarkan | 30 000 ms, hanya saat `document.visibilityState === "visible"`; segarkan sekali saat tab kembali terlihat |
  | Panggung | 1440×960 px, skala = lebar kontainer ÷ 1440, tinggi = 960 × skala |
  | Gedung tampil | mulai breakpoint `xl` (1280 px), karena sidebar admin memakan ~330 px dan di bawah itu teks gelembung terlalu kecil untuk dibaca. Di bawahnya, gedung diganti daftar Ringkasan |
  | Transisi pindah ruang | `transform` 1200 ms `ease-in-out`; tanpa transisi saat `prefers-reduced-motion` |
  | Potong judul | maks 60 karakter. Lebih dari itu: 59 karakter pertama (trimEnd) + "…" |
  | Aktivitas terbaru | 12 entri |
  | Catatan papan kecil | maks 2 per kolom |

- **Ruang kerja per peran:** `analis`, `copywriter`, `desainer`, `video editor` → `meja`; `strategi` → `rapat`; `pengelola iklan` → `garasi`. Agen tanpa pekerjaan → `balkon`.
- **Kolom papan** (`KolomGedung`, urutan tetap):

  | Kolom | Isi |
  |---|---|
  | Analisis | laporan `draf` |
  | Rapat | laporan `siap dibahas` dan keputusan `usulan` |
  | Brief | tugas `brief` atau `umum` berstatus `antre`, `dikerjakan`, `revisi` |
  | Produksi | tugas jenis lain (bukan `brief`/`umum`) berstatus `antre`, `dikerjakan`, `revisi` |
  | Setuju | semua tugas `menunggu persetujuan` |
  | Tayang | selalu kosong (langkah 5) |

  Tugas `disetujui`/`dibatalkan`, keputusan `dikonfirmasi`/`ditolak`, dan laporan `sudah dibahas` tidak tampil di papan. Di tiap kolom, urutkan berdasarkan `diubah`, terbaru di atas.
- **Tautan:** laporan → `/laporan/<id>`, keputusan → `/tugas/keputusan/<id>`, tugas → `/tugas/<id>`.
- Baris rusak sudah dibuang repo (3a). Riwayat yang `objekId`-nya tidak dikenal juga dilewati. Tab yang belum ada dibaca sebagai daftar kosong, dan halaman tetap tampil.
- **Aksesibilitas:**
  - Pemandangan diberi `aria-hidden="true"`.
  - Karakter dan catatan papan adalah tautan dengan `aria-label` berisi peran, ruang, dan gelembungnya, ditambah cincin `focus-visible`.
  - Daftar Ringkasan menjadi pengganti gedung di layar kecil.
- Mockup HTML adalah acuan rupa, bukan kode jadi. Jangan menyalin `support.js`, `<x-dc>`, `<helmet>`, atau link font Google: aplikasi sudah memakai Inter dari `@fontsource-variable/inter`.

## Review Focus

1. **Judul tugas sangat panjang, atau satu agen punya banyak tugas.** Gelembung tetap satu baris judul terpotong ditambah "(+N lagi)", dan tidak meluap keluar panggung. Itu juga berlaku di lebar 1280. → tes potong dan "+N lagi" di Task 1, cek tangkapan layar di Task 3.
2. **Semua agen menganggur.** Enam karakter di balkon tidak saling tumpang tindih, dan label namanya terbaca. → tes jarak posisi balkon di Task 3, ditambah tangkapan layar.
3. **Data kosong** (tab belum dibuat). Hasilnya: semua agen di balkon, papan "Kosong", Aktivitas "Belum ada aktivitas.", meja kamu "Tidak ada yang menunggu kamu.", tanpa galat. → tes di Task 1, dan tangkapan layar data kosong di Task 3.
4. **Tab browser disembunyikan lama.** Tidak ada `router.refresh()` selama tersembunyi, supaya kuota Sheets tidak terbuang. Saat tab kembali terlihat, segarkan sekali. → pengecekan manual di Task 3, dengan logika di `harusSegarkan` yang dites.
5. **Riwayat menunjuk tugas atau keputusan yang tidak ada lagi** (baris dihapus manual di Sheets). Entri itu dilewati, dan halaman tidak jatuh. → tes di Task 1.

---

### Task 1: Logika keadaan gedung

**Files:**
- Create: `src/lib/gedung/susun.ts`
- Test: `tests/lib/gedung/susun.test.ts`

**Interfaces:**
- Consumes: `Laporan` (`src/lib/laporan/types.ts`); `Keputusan`, `Tugas`, `Riwayat`, `Peran`, `PERAN` (`src/lib/tugas/types.ts`); `statusAktif` (`src/lib/tugas/status.ts`); `putaranBerikutnya` (`src/lib/tugas/putaran.ts`)
- Produces:
  ```ts
  export type Ruang = "balkon" | "meja" | "rapat" | "garasi";
  export const RUANG_KERJA: Record<Peran, Exclude<Ruang, "balkon">>;
  export const LABEL_PERAN: Record<Peran, string>;   // "Analis", "Strategi", "Copywriter", "Desainer", "Video editor", "Pengelola iklan"
  export const LABEL_RUANG: Record<Ruang, string>;   // "balkon", "meja kerja", "ruang rapat", "garasi"
  export type KeadaanAgen = { peran: Peran; label: string; ruang: Ruang; gelembung: string; tautan: string | null; aktif: number; menunggu: number };
  export const KOLOM_GEDUNG: readonly ["Analisis", "Rapat", "Brief", "Produksi", "Setuju", "Tayang"];
  export type KolomGedung = (typeof KOLOM_GEDUNG)[number];
  export type KartuPapan = { id: string; judul: string; label: string; tautan: string };
  export type MejaKamu = { usulan: number; tugas: number; jumlah: number; teks: string; tautan: string };
  export type LabelLantai = { judul: string; isi: string };
  export type AktivitasItem = { waktu: string; judul: string; dari: string; ke: string; pelaku: string; catatan: string; tautan: string };
  export type Gedung = {
    agen: KeadaanAgen[];                           // 6 item, urutan PERAN
    papan: Record<KolomGedung, KartuPapan[]>;
    mejaKamu: MejaKamu;
    lantai: { l3: LabelLantai; l2: LabelLantai; l1: LabelLantai };
    ringkas: string;
    aktivitas: AktivitasItem[];
  };
  export function potong(teks: string, maks?: number): string;   // default 60
  export function susunGedung(d: { laporan: Laporan[]; keputusan: Keputusan[]; tugas: Tugas[]; riwayat: Riwayat[] }, now: Date): Gedung;
  ```

**Aturan agen** (P = `putaranBerikutnya(now)`; "aktif" = tugas peran itu dengan `statusAktif`, semua jenis termasuk `umum`):
- Tugas utama = yang aktif dengan prioritas `dikerjakan` > `revisi` > `antre`. Kalau setara, `diubah` terbaru. `aktif` = jumlah tugas aktif. `menunggu` = jumlah tugas peran itu yang `menunggu persetujuan`.
- Ada tugas utama → `ruang = RUANG_KERJA[peran]`, `tautan = /tugas/<id>`, dan gelembung:
  - `dikerjakan`: `Mengerjakan: <potong(judul)>`
  - `revisi`: `Merevisi: <potong(judul)>. Lanjut <P>.`
  - `antre`: `Antre: <potong(judul)>. Mulai <P>.`
  - Kalau `aktif > 1`, tambahkan ` (+<aktif-1> lagi)` di akhir.
- Tanpa tugas aktif:
  - **Analis** dengan laporan `draf` (terbaru) → `meja`, `Menyusun laporan: <potong(judul)>`, tautan laporan.
  - **Strategi** dengan keputusan `usulan` → `rapat`, `<n> usulan keputusan menunggu konfirmasimu.`, tautan ke keputusan itu kalau n = 1, kalau lebih ke `/tugas`.
  - **Strategi** tanpa usulan tapi ada laporan `siap dibahas` (terbaru) → `rapat`, `Laporan siap dibahas: <potong(judul)>`, tautan laporan.
  - Selain itu → `balkon`. Kalau `menunggu > 0`: `Menunggu persetujuanmu: <menunggu> tugas.`, tautan ke tugas itu kalau satu, kalau lebih ke `/tugas`. Kalau tidak: `Santai, belum ada tugas.`, `tautan = null`.

**Meja kamu:**
- `usulan` = keputusan `usulan`. `tugas` = tugas `menunggu persetujuan`. `jumlah` = keduanya.
- `teks`:
  - 0 → `Tidak ada yang menunggu kamu.`
  - selain itu → bagian yang tidak nol (`<tugas> tugas`, `<usulan> usulan`) digabung dengan ` dan `, lalu ` menunggu persetujuanmu.`
- `tautan` = item itu kalau `jumlah = 1`, kalau tidak `/tugas`.

**Label lantai dan ringkas:**
- `l3` = `{ judul: "Balkon · santai", isi: "Agen tanpa tugas: <n balkon>" }`.
- `l2` = `{ judul: "Area kerja & rapat", isi: "Bekerja: <n di meja atau rapat> · selesai: <s>" }`. Di sini s = tugas `disetujui` dengan `diubah` ≤ 7 hari dari `now`.
- `l1` = `{ judul: "Ruang tamu & garasi", isi: "Menunggu kamu: <jumlah>" }`.
- `ringkas` = `<n tugas aktif> tugas berjalan · putaran berikutnya <P>`.

**Aktivitas:**
- Riwayat yang `objekId`-nya dikenal: tugas memakai `judul`, keputusan memakai `teks`. Diurutkan `waktu` terbaru dulu. Kalau sama, urutan asli dibalik.
- Ambil 12. `tautan` mengikuti objek.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("data kosong: 6 agen di balkon 'Santai, belum ada tugas.', papan kosong semua, meja kamu 'Tidak ada yang menunggu kamu.', aktivitas []");
it("copywriter dengan tugas antre di 10:00 WIB → meja, 'Antre: <judul>. Mulai ±13.00.', tautan /tugas/<id>");
it("prioritas dikerjakan > revisi > antre dan '(+2 lagi)' untuk 3 tugas aktif");
it("potong: 61 karakter → 59 karakter + '…'; 60 karakter tetap utuh");
it("strategi: 1 usulan → rapat dengan tautan keputusan; 2 usulan → tautan /tugas; hanya laporan siap dibahas → 'Laporan siap dibahas: ...'");
it("analis tanpa tugas dengan laporan draf → meja 'Menyusun laporan: ...'");
it("agen hanya punya tugas menunggu persetujuan → balkon 'Menunggu persetujuanmu: 2 tugas.'");
it("pengelola iklan dengan tugas iklan baru antre → garasi");
it("papan: brief dan umum aktif di Brief, copy di Produksi, semua menunggu persetujuan di Setuju, disetujui/dibatalkan tidak tampil, Tayang kosong, urut diubah terbaru");
it("meja kamu: 2 tugas + 1 usulan → '2 tugas dan 1 usulan menunggu persetujuanmu.' tautan /tugas; 1 tugas → tautan /tugas/<id>");
it("lantai: selesai menghitung disetujui ≤ 7 hari saja");
it("aktivitas: riwayat dengan objekId tak dikenal dilewati, maks 12, terbaru dulu");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/gedung/susun.test.ts`
Expected: FAIL (modul belum ada).

- [ ] **Step 3: Implementasi `susunGedung` dan `potong` di `src/lib/gedung/susun.ts`** sesuai aturan di atas. Fungsi murni: tanpa I/O, dan waktu hanya dari `now`.

- [ ] **Step 4: Jalankan dan pastikan lulus**

Run: `npx vitest run tests/lib/gedung/susun.test.ts && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/gedung/susun.ts tests/lib/gedung/susun.test.ts
git commit -m "feat(gedung): logika keadaan gedung dari tugas, keputusan, dan laporan"
```

---

### Task 2: Pemandangan, karakter, dan gelembung

Pekerjaan visual tanpa data. Rupanya mengikuti `gedung-difund-3d.png`, dan ukuran serta transform diambil dari `gedung-difund-3d.html`.

**Files:**
- Create:
  - `src/components/gedung/Panggung.tsx` (klien)
  - `src/components/gedung/latar.ts`
  - `src/components/gedung/Latar.tsx`
  - `src/components/gedung/Karakter.tsx`
  - `src/components/gedung/Gelembung.tsx`

**Interfaces:**
- Consumes: `Peran` (`src/lib/tugas/types.ts`)
- Produces:
  ```ts
  // Panggung.tsx ("use client"): bungkus 1440×960 yang diskalakan ke lebar kontainer (ResizeObserver).
  // Kontainer luar: position relative, overflow hidden, tinggi = 960 × skala. Sebelum ukuran pertama terbaca: visibility hidden.
  // Di dalamnya: lapisan langit (2D) + akar 3D yang sama dengan mockup:
  //   perspective 2000px, origin 52% 56%; akar 1000×758 di left 200 top 96, preserve-3d, rotateY(-14deg) rotateX(-3deg).
  export function Panggung(props: { latar: React.ReactNode; isi3d: React.ReactNode; isi2d?: React.ReactNode }): JSX.Element;
  // latar.ts: bidang statis gedung sebagai data
  export type Bidang = { w: number; h: number; t: string; bg: string; gaya?: React.CSSProperties };
  export const BIDANG: Bidang[];     // t = transform persis dari mockup; transform-origin 0 0
  // Latar.tsx: render BIDANG + elemen SVG statis (pohon, bukit, awan, mobil, motor, tanaman, lampu, papan "Kopi Difund", sofa), semua aria-hidden
  export function LatarLangit(): JSX.Element;   // bagian 2D di belakang akar 3D (langit, bukit, awan, pohon)
  export function Latar3D(): JSX.Element;       // bagian di dalam akar 3D
  // Karakter.tsx
  export const WARNA_PERAN: Record<Peran | "pemilik", string>;   // warna garis atas gelembung
  export function Karakter(props: { siapa: Peran | "pemilik"; pose: "berdiri" | "duduk" }): JSX.Element;  // SVG, aria-hidden
  // Gelembung.tsx
  export function Gelembung(props: { nama: string; sub: string; warna: string; children: React.ReactNode; lebar?: number }): JSX.Element;
  ```

**Keputusan rupa:**
- Ambil dari mockup semua bidang gedung: lantai, dinding, balkon dengan atap, lampu dan pagar, pojok "Kopi Difund", dinding kaca ruang rapat, garasi beserta mobil dan motor, ruang tamu dengan sofa, meja, dan lampu, tanaman, serta jalan.
- Buang semua yang dinamis: karakter, gelembung, isi papan tugas, kartu judul kiri atas, dan label lantai kanan. Bingkai papan tugas yang kosong tetap ada.
- Area kerja lantai 2 punya **4 meja** dengan jarak sama, untuk analis, copywriter, desainer, dan video editor. Mockup hanya punya 3 meja. Meja keempat meniru meja yang ada.
- Karakter mengikuti mockup:

  | Siapa | Rupa |
  |---|---|
  | analis | kacamata, baju biru |
  | copywriter | kerudung merah muda |
  | desainer | baju oranye, topi merah |
  | strategi | baju hijau |
  | video editor | baju ungu, membawa cangkir |
  | pengelola iklan | baju teal, topi |
  | pemilik | baju hitam, memegang tablet |

  - Tiap karakter punya pose `berdiri` (59×128) dan `duduk` (54×100).
  - Pose yang tidak ada di mockup dibuat dengan pola tubuh yang sama: pose duduk memakai kaki menekuk seperti karakter pemilik di mockup.
- Gelembung mengikuti mockup: putih, radius 12, garis atas 4px warna peran, Inter 12px. Baris pertama `<nama> · <sub>` (sub abu-abu), ekor segi empat diputar 45°.
- Ubah transform string mockup menjadi data `BIDANG` dengan skrip sekali pakai. Skripnya tidak di-commit.

- [ ] **Step 1: Buat halaman uji sementara** `src/app/minta/uji-gedung/page.tsx`. Jalur `minta` dikecualikan dari middleware. Halaman ini merender `Panggung` dengan `LatarLangit`, `Latar3D`, ketujuh karakter dalam dua pose, dan satu gelembung contoh di posisi mockup.

- [ ] **Step 2: Implementasi komponen di atas.**

- [ ] **Step 3: Verifikasi**

Run: `npx tsc --noEmit && npm run lint && npm run build`
Expected: semua lulus.

Lalu jalankan `npm run dev` dengan env tiruan dan ambil tangkapan layar Playwright `/minta/uji-gedung` di lebar 1440 dan 1024. Bandingkan dengan `gedung-difund-3d.png`:
- bentuk gedung, warna, dan perspektif sama;
- ada 4 meja;
- tidak ada bidang yang melayang atau bolong;
- di lebar 1024, panggung mengecil utuh tanpa scroll horizontal.

Lampirkan path tangkapan layar di laporan. **Hapus `src/app/minta/` sebelum commit.**

- [ ] **Step 4: Commit**

```bash
git add src/components/gedung
git commit -m "feat(gedung): pemandangan gedung, karakter, dan gelembung"
```

---

### Task 3: Halaman Ruang kerja

**Files:**
- Create:
  - `src/components/gedung/posisi.ts`
  - `src/components/gedung/AdeganGedung.tsx` (klien)
  - `src/components/gedung/Segarkan.tsx` (klien)
  - `src/components/gedung/RuangKerjaView.tsx`
  - `src/app/(admin)/ruang-kerja/page.tsx`
- Modify: `src/components/Sidebar.tsx` (item "Ruang kerja"), `src/components/Topbar.tsx` (judul untuk `/ruang-kerja`)
- Test: `tests/lib/gedung/posisi.test.ts`

**Interfaces:**
- Consumes:
  - Task 1: `susunGedung`, `Gedung`, `KeadaanAgen`, `Ruang`, `KOLOM_GEDUNG`, `LABEL_RUANG`
  - Task 2: semua komponen
  - repo: `createKerjaRepo` (`src/lib/tugas/createRepo.ts`), dengan `laporan.list()`, `keputusan.list()`, `tugas.list()`, `riwayat.list()`
  - tampilan: `labelStatus`, `labelPelaku` (`src/components/tugas/Timeline.tsx`), `waktuLabel`, `PageHeader`, `card`, `LoadError`
- Produces:
  ```ts
  // posisi.ts — koordinat di ruang akar 3D (1000×758, sama dengan mockup), titik = kaki karakter
  export type Titik = { x: number; y: number; z: number };
  export const POSISI: Record<Peran, { kerja: Titik; balkon: Titik }>;
  export const POSISI_PEMILIK: Titik;
  export function poseDi(peran: Peran, ruang: Ruang): "berdiri" | "duduk";  // duduk hanya di meja
  export function harusSegarkan(terlihat: boolean, sejakTerakhirMs: number, intervalMs: number): boolean;  // terlihat && sejak ≥ interval
  // AdeganGedung.tsx ("use client"): adegan 3D dengan data
  export function AdeganGedung(props: { gedung: Gedung }): JSX.Element;
  // RuangKerjaView.tsx: isi halaman di bawah PageHeader (gedung, ringkasan, papan, aktivitas); Segarkan dipasang di page.tsx
  export function RuangKerjaView(props: { gedung: Gedung }): JSX.Element;
  // Segarkan.tsx ("use client")
  export function Segarkan(): null;
  ```

**Isi halaman** (`PageHeader` "Ruang kerja" + intro dari Global Constraints):
1. **Gedung** (`hidden xl:block`):
   - Di dalam `Panggung`, tiap agen digambar di `POSISI[peran].kerja` atau `.balkon` sesuai `ruang`. Karakternya dibungkus tautan dengan transform `translate3d(...) rotateY(14deg)` dan `transform-origin: 50% 100%`, seperti karakter mockup.
   - Agen yang bekerja selalu bergelembung. Agen di balkon menampilkan label nama kecil, dan gelembungnya muncul saat `:hover` atau `:focus-visible`.
   - Pemilik duduk di ruang tamu dengan gelembung `Kamu · Pemilik`. Isinya `mejaKamu.teks`, ditambah tombol "Lihat dan setujui" ke `mejaKamu.tautan` kalau `jumlah > 0`. Di meja ada tumpukan kertas sebanyak `min(jumlah, 8)` lembar.
   - Papan kecil di ruang rapat berisi 6 kolom `KOLOM_GEDUNG`. Tiap kolom berisi jumlah dan paling banyak 2 catatan berjudul terpotong, dan seluruh papan menautkan ke `#papan`.
   - Kartu kiri atas berisi "Gedung Difund" dan `ringkas`. Label lantai di kanan berisi `lantai.l3/l2/l1`.
2. **Ringkasan** (`xl:hidden`): satu baris per agen dan pemilik, berisi nama, ruang (`LABEL_RUANG`), gelembung, dan tautan kalau ada.
3. **Papan** (`id="papan"`): 6 kolom penuh dengan kartu `KartuPapan`, yaitu judul dan label, sebagai tautan. Kolom kosong bertuliskan "Kosong". Kolom Tayang memakai catatan "Mulai di langkah pemasangan Meta." Di layar kecil, kolom ditumpuk ke bawah.
4. **Aktivitas terbaru:**
   - Format tiap entri: `waktuLabel(waktu)` · `labelPelaku(pelaku)` · judul (tautan) · `labelStatus(dari)` → `labelStatus(ke)`. Kalau `dari` kosong, tulis "dibuat: `labelStatus(ke)`".
   - Catatan ditampilkan kalau ada.
   - Kalau kosong: "Belum ada aktivitas."
5. `<Segarkan />`:
   - Interval 1 detik memeriksa `harusSegarkan(document.visibilityState === "visible", sejak, 30000)`, lalu memanggil `router.refresh()`.
   - Saat `visibilitychange` menjadi terlihat dan sudah ≥ 30 detik, segarkan sekali.
   - Komponen ini tidak merender apa pun.
- Galat memuat: `PageHeader` + `LoadError`, seperti `/tugas`, ditambah `<Segarkan />` supaya galat sementara pulih sendiri.
- Halaman: `export const dynamic = "force-dynamic"`. Kelima daftar dibaca dengan `Promise.all`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("POSISI punya kerja dan balkon untuk keenam peran");
it("enam titik balkon berjarak x ≥ 70 satu sama lain dan semuanya di lantai balkon (y sama)");
it("empat titik meja (analis, copywriter, desainer, video editor) berbeda dan berjarak x ≥ 150");
it("poseDi: duduk hanya untuk ruang meja");
it("harusSegarkan: false saat tersembunyi; false sebelum 30 detik; true saat terlihat dan ≥ 30 detik");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/gedung/posisi.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementasi** `posisi.ts` (titik meja dan rapat dari meja dan kursi Task 2, pemilik dari mockup), komponen, halaman, Sidebar, dan Topbar.

- [ ] **Step 4: Verifikasi**

Run: `npm test && npx tsc --noEmit && npm run lint && npm run build`
Expected: semua lulus, dan `/ruang-kerja` ada di daftar route build.

Lalu periksa tampilan dengan data palsu:
1. Buat halaman uji sementara `src/app/minta/uji-gedung/page.tsx`. Halaman ini merender `RuangKerjaView` dari `susunGedung(...)` dengan tiga set data:
   - **(a) kosong;**
   - **(b) ramai:**
     - setiap peran punya tugas, satu dengan judul 120 karakter dan 3 tugas aktif;
     - ada 2 usulan;
     - ada 3 tugas menunggu persetujuan;
     - ada laporan draf;
   - **(c) semua menganggur**, dengan 1 tugas menunggu persetujuan.
2. Ambil tangkapan layar Playwright di lebar 1440, 1024, dan 390 untuk masing-masing.
3. Periksa:
   - gelembung tidak meluap dan tidak terpotong tepi panggung;
   - enam karakter balkon tidak bertumpuk;
   - di lebar 390 gedung tersembunyi, dan Ringkasan, Papan, serta Aktivitas tampil;
   - fokus Tab berpindah ke tiap karakter dengan cincin terlihat.
4. Ubah satu tugas di data uji dari antre ke menunggu persetujuan, lalu render ulang tanpa memuat ulang halaman. Pastikan karakter bergerak ke balkon dengan transisi.
5. Hapus `src/app/minta/` sebelum commit.

- [ ] **Step 5: Commit**

```bash
git add src/components/gedung "src/app/(admin)/ruang-kerja" src/components/Sidebar.tsx src/components/Topbar.tsx tests/lib/gedung/posisi.test.ts
git commit -m "feat(gedung): halaman Ruang kerja dengan gedung, papan, dan aktivitas"
```

---

## Setelah merge dan deploy (bukan tugas kode)

Tidak ada pengaturan baru: tanpa env, tanpa tab, tanpa tugas terjadwal. Pemilik membuka **Ruang kerja** dan memeriksa tiga hal:
1. Copywriter ada di balkon. Tugas copy sudah disetujui, jadi tidak ada tugas aktif.
2. Kolom Setuju kosong.
3. Aktivitas terbaru menampilkan persetujuan tugas copy.

Lalu catat satu keputusan baru dan pastikan agennya pindah ke meja dalam 30 detik.
