# Langkah 5: Pasang di Meta — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Tujuan:** Difund menjalankan tiga perubahan Meta yang disiapkan agen, setiap kali hanya setelah pemilik menekan tombol:
- **iklan baru:** dibuat PAUSED dulu, lalu ditayangkan;
- **jeda iklan;**
- **ubah anggaran.**

Iklan baru selalu memakai paket konten gambar yang sudah disetujui pemilik.

**Arsitektur:**
- Agen tidak pernah menyentuh Meta. Agen hanya menyusun **aksi**, yaitu rencana terstruktur yang disimpan di tab baru `AksiMeta`, lewat `POST /api/agen/tugas/<id>/aksi`. Daftar kampanye dan ad set yang boleh dipakai agen dibaca dari `GET /api/agen/program/<id>/meta`.
- Pemilik membuka kartu tugas dan menekan tombol. Server action Difund (khusus pemilik) lalu memanggil Marketing API dengan `META_ACCESS_TOKEN`.
- "Siapkan di Meta" berjalan bertahap dan bisa dilanjutkan:
  1. unggah gambar;
  2. buat creative;
  3. buat iklan PAUSED.

  ID hasil tiap tahap disimpan di aksi. "Coba lagi" melanjutkan dari tahap yang belum selesai, tanpa menggandakan objek di Meta.

**Teknologi:** Next.js 15.5 App Router, React 19, TypeScript strict, Tailwind v4, zod v4, googleapis (Drive v3), Vitest. Graph API lewat `fetch`, seperti `src/lib/meta/graph.ts`. Tidak ada dependensi npm baru.

**Spesifikasi:** `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md` 6.6 dan 8 (langkah 5). Keputusan pembuat rencana di bawah ditulis balik ke spesifikasi oleh Task 7.

**Keputusan pembuat rencana (12 Des 2026):**

| Pertanyaan | Keputusan | Alasan |
|---|---|---|
| Status `tayang` di spesifikasi | Status tugas tetap enam yang ada. Tugas `iklan baru` menjadi `disetujui` saat iklan ditayangkan. Kata "Tayang", "Disiapkan", dan "Gagal" adalah status **aksi** yang tampil di kartu. | Menambah status tugas akan mengubah papan, timeline, gedung, dan aturan agen sekaligus, tanpa manfaat bagi pemilik. |
| Gambar feed dan story | Bila versi konten punya 1080×1080 **dan** 1080×1920: satu creative dengan *placement asset customization* (`asset_feed_spec`, label `feed` dan `story`). Bila hanya satu ukuran: creative biasa `object_story_spec.link_data`. | Satu iklan yang tampil benar di feed dan story. Inilah cara yang didokumentasikan Meta. |
| Teks iklan | Diambil dari baris konten versi yang disetujui (`teksUtama`, `judul`, `deskripsi`). Agen tidak bisa mengubahnya di aksi. | Yang tayang sama persis dengan yang disetujui pemilik. |
| URL tujuan | Default `url_tujuan` program. Bila kolom itu kosong, `https://www.amalsholeh.com/<slug>`. Agen boleh mengganti URL hanya dengan URL `https:` di host `amalsholeh.com`, `www.amalsholeh.com`, atau host `url_tujuan` program. | Lalu lintas iklan tidak bisa diarahkan ke situs lain. |
| CTA | Pilihan Meta: `DONATE_NOW` (default), `LEARN_MORE`, `SIGN_UP`. | Cukup untuk program donasi. |
| Revisi atau batal setelah iklan PAUSED dibuat | Difund mengarsipkan iklan itu (`status=ARCHIVED`) dulu. Bila pengarsipan gagal, tidak ada yang berubah dan galat ditampilkan. | Tidak ada iklan yatim berstatus PAUSED di akun. |
| Kepemilikan target | Setiap ID kampanye, ad set, atau iklan di aksi harus berada di kampanye program (tab Kampanye). Diperiksa saat agen mengirim aksi **dan** lagi saat eksekusi. | Agen yang salah ID tidak bisa menyentuh program lain. |

## Global Constraints

- Semua teks antarmuka, pesan galat, dan panduan dalam bahasa Indonesia yang jelas.
- Rahasia hanya di env. `META_ACCESS_TOKEN` dikirim hanya sebagai header `Authorization: Bearer`, tidak pernah di URL, log, Sheets, atau respons API. Pesan galat Meta dilewatkan `safeMessage`.
- **Tidak ada yang ACTIVE atau berubah di Meta tanpa klik pemilik.**
  - Rute `/api/agen/*` tidak boleh memanggil endpoint Meta yang menulis.
  - Semua tulisan ke Meta hanya lewat server action yang memeriksa `isOwner`.
- Permintaan **tulis** ke Graph API (`POST`) **tidak** diulang otomatis (tanpa `fetchWithRetry`), supaya tidak ada duplikat. Permintaan baca tetap memakai `getJson` yang sudah ada.
- **Mata uang:** nilai anggaran Graph API memakai offset mata uang akun.
  - Offset 1 untuk `CLP, COP, CRC, HUF, IDR, ISK, JPY, KRW, PYG, TWD, VND`; offset 100 untuk mata uang lain.
  - Untuk IDR, `daily_budget=50000` berarti Rp50.000.
  - Mata uang dibaca dari `act_<id>?fields=currency`.
  - Semua angka anggaran di API agen dan di kartu dalam satuan utama mata uang (rupiah).
- **Kolom baru tab Program**, setelah `folder_konten_id` (kolom N–P), urut:
  ```
  meta_page_id, meta_ig_user_id, url_tujuan
  ```
- **Tab baru `AksiMeta`** di spreadsheet konfigurasi, dengan header persis:
  ```
  id, tugas_id, program_id, jenis, rincian_json, meta_json, status, pesan, dibuat, diubah
  ```
  - ID berawalan `aks_` + 8 hex.
  - Satu aksi per tugas. Kiriman ulang agen menimpa baris yang sama.
- **Status aksi:**
  ```
  rencana → diproses → disiapkan → diproses → selesai
                    ↘ gagal (bisa dicoba lagi)
  disiapkan → diarsipkan   (saat revisi atau batal)
  ```
  `diproses` adalah kunci. Eksekusi kedua ditolak dengan pesan "Sedang diproses, tunggu sebentar" selama `diubah` kurang dari 120 detik yang lalu. Setelah itu kunci dianggap basi dan boleh diambil alih.
- **Nama objek di Meta:**
  - creative: `Difund <tugasId> v<versi>`;
  - iklan: `namaIklan` dari aksi, maksimal 200 karakter.
- `object_story_spec` memakai `instagram_user_id`, bukan `instagram_actor_id` (sudah usang sejak v22). Bila `meta_ig_user_id` kosong, field ini tidak dikirim.
- Iklan baru dibuat dengan `status=PAUSED`. Satu-satunya jalan ke `ACTIVE` adalah tombol "Tayangkan".

## Review Focus

1. **Siapkan gagal di tengah.** Contoh: gambar sudah terunggah tetapi creative ditolak Meta.
   - Aksi menjadi `gagal` dengan pesan Meta, dan hash gambar tetap tersimpan di `meta_json`.
   - "Coba lagi" tidak mengunggah ulang gambar dan tidak membuat creative atau iklan kedua.
   - Tes ada di Task 4.
2. **Klik ganda atau dua tab.** Eksekusi kedua saat status `diproses` (kurang dari 120 detik) ditolak tanpa memanggil Meta. Tes ada di Task 4.
3. **Target bukan milik program.** Contoh: ad set dari kampanye program lain, atau ID salah ketik. `POST aksi` menjawab 400, dan eksekusi menolak dengan pesan jelas tanpa menulis ke Meta. Tes ada di Task 3 dan Task 4.
4. **Konten berubah setelah aksi disusun.** Aksi mengunci `kontenTugasId` dan `versi`. Eksekusi menolak bila tugas konten tidak lagi `disetujui` atau versi itu tidak ada. Tes ada di Task 3 dan Task 4.
5. **Anggaran di tempat yang tidak didukung.** Kampanye atau ad set memakai anggaran total (lifetime), atau agen menyebut kampanye padahal anggaran ada di ad set. Hasilnya pesan yang menyebut apa yang harus dilakukan, tanpa menulis. Tes ada di Task 2 dan Task 3.

---

### Task 1: Default iklan per program dan pemeriksaan akses Meta di Pengaturan

**Files:**
- Modify:
  - `src/lib/config/types.ts`
  - `src/lib/config/repo.ts` (header dan rentang `A2:P`, `A${n}:P${n}`)
  - `src/lib/config/forms.ts`
  - `src/components/ProgramForm.tsx`
  - `src/app/(admin)/pengaturan/page.tsx`
  - `src/lib/config/slug.ts`
- Create: `src/lib/meta/akses.ts`
- Test: `tests/lib/config/repo.test.ts`, `tests/lib/config/forms.test.ts`, `tests/lib/config/slug.test.ts`, `tests/lib/meta/akses.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // Program
  metaPageId: string; metaIgUserId: string; urlTujuan: string; // "" = belum diisi
  // slug.ts
  export function urlTujuanProgram(p: Pick<Program, "id" | "metabaseProgramParam" | "urlTujuan">): string; // urlTujuan || urlHalamanProgram(p)
  // akses.ts
  export type AksesMeta = {
    izin: { adsManagement: boolean } | { galat: string };
    page: { nama: string } | { galat: string } | null;      // null = ID kosong
    instagram: { username: string } | { galat: string } | null;
  };
  export function periksaAksesMeta(p: Pick<Program, "metaPageId" | "metaIgUserId">, fetchImpl?: typeof fetch): Promise<AksesMeta>;
  ```

- [ ] **Step 1: Tulis tes yang gagal**
  - **`repo.test.ts`:**
    - **`listPrograms membaca baris A–M lama dengan default kolom N–P kosong`.**
    - **`listPrograms membaca kolom N–P`:** `"1234567890"`, `"17841400000000000"`, `"https://www.amalsholeh.com/sedekahrutinsubuh?utm_source=meta"`.
    - **`upsertProgram menulis A–P`.**
    - **`ensureTabs melebarkan header 13 kolom ke A1:P1`.**
  - **`forms.test.ts`:**
    - **`meta_page_id dan meta_ig_user_id harus angka atau kosong`.** `"abc"` menghasilkan galat `"ID Page Facebook harus berupa angka"`, dan untuk Instagram `"ID akun Instagram harus berupa angka"`.
    - **`url_tujuan harus https atau kosong`.** `"http://x.com"` menghasilkan `"URL tujuan harus diawali https://"`.
  - **`slug.test.ts`:** `urlTujuanProgram` memakai `urlTujuan` bila terisi, dan `https://www.amalsholeh.com/<slug>` bila kosong.
  - **`akses.test.ts`** memakai `fetchImpl` palsu yang mencocokkan URL:
    - `/me/permissions` berisi `{permission:"ads_management",status:"granted"}` menghasilkan `izin.adsManagement === true`.
    - Page menjawab `{name:"Amal Sholeh"}` menghasilkan `page.nama`.
    - Instagram menjawab `{error:{message:"Unsupported get request",code:100}}` menghasilkan `instagram.galat` berisi `"Unsupported get request"`.
    - `metaIgUserId` kosong menghasilkan `instagram === null` tanpa memanggil fetch untuk Instagram.
    - Galat jaringan di satu bagian tidak menggagalkan bagian lain.
    - URL tidak pernah memuat `access_token`.
- [ ] **Step 2: Jalankan dan pastikan gagal.** Perintah: `npx vitest run tests/lib/config tests/lib/meta/akses.test.ts`. Hasil: FAIL.
- [ ] **Step 3: Implementasi**
  - **Kolom dan formulir.** Kolom N–P mengikuti pola Task 1 Langkah 4. Field formulir ditambahkan setelah "Tipe aksi hasil Meta":

    | Field | Bantuan |
    |---|---|
    | ID Page Facebook | "Angka ID Page yang dipakai iklan. Lihat di Business Settings → Pages." |
    | ID akun Instagram | "Opsional. Angka ID akun Instagram (Business Settings → Instagram accounts). Kosong = iklan tampil atas nama Page." |
    | URL tujuan | "Opsional. Kosong = halaman program amalsholeh.com/&lt;slug&gt;." |

  - **`periksaAksesMeta`.** Tiga pembacaan paralel memakai `getJson` dan `graphUrl`:
    - `me/permissions`;
    - `<pageId>?fields=name`;
    - `<igId>?fields=username`.

    Tiap bagian ditangkap sendiri, dengan galat dilewatkan `safeMessage`.
  - **Halaman Pengaturan.** Untuk tiap program yang punya `metaPageId`, tampilkan blok "Akses Meta" di dalam `<details>` program:
    - "Izin ads_management: ada/tidak ada";
    - "Page: <nama>" atau galat;
    - "Instagram: @<username>" atau galat.

    Ambil datanya di server dengan `Promise.all` per program. Kegagalan hanya memengaruhi baris itu.
- [ ] **Step 4: Jalankan tes, `npx tsc --noEmit`, dan `npm run lint`.** Hasil: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(pengaturan): Page, Instagram, URL tujuan, dan cek akses Meta per program"`

---

### Task 2: Klien tulis Meta dan pembaca objek

**Files:**
- Modify: `src/lib/meta/graph.ts`
- Create: `src/lib/meta/tulis.ts`, `src/lib/meta/objek.ts`, `src/lib/meta/creative.ts`, `src/lib/meta/uang.ts`
- Test: `tests/lib/meta/tulis.test.ts`, `tests/lib/meta/objek.test.ts`, `tests/lib/meta/creative.test.ts`, `tests/lib/meta/uang.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // graph.ts
  export async function postForm(path: string, form: Record<string, string>, fetchImpl: typeof fetch): Promise<unknown>; // POST graph.facebook.com/<ver>/<path>, body x-www-form-urlencoded, tanpa retry; galat → MetaApiError
  // uang.ts
  export function offsetMataUang(kode: string): 1 | 100;
  export function keSatuanMeta(nilai: number, kode: string): number;   // rupiah → nilai Graph
  export function dariSatuanMeta(nilai: number | string, kode: string): number;
  // objek.ts
  export type Level = "campaign" | "adset" | "ad";
  export type KampanyeMeta = { id: string; nama: string; status: string; objective: string; anggaranHarian: number | null; anggaranTotal: number | null; adset: AdsetMeta[] };
  export type AdsetMeta = { id: string; nama: string; status: string; anggaranHarian: number | null; anggaranTotal: number | null; dinamis: boolean };
  export function bacaMataUang(adAccountId: string, f?: typeof fetch): Promise<string>;
  export function bacaKampanyeProgram(adAccountId: string, campaignIds: string[], f?: typeof fetch): Promise<KampanyeMeta[]>;
  export function kampanyeDari(level: Level, id: string, f?: typeof fetch): Promise<{ campaignId: string; nama: string; status: string }>; // campaign: dirinya; adset/ad: fields=campaign_id,name,effective_status
  export type TempatAnggaran = { level: "campaign" | "adset"; id: string; nama: string; harianSekarang: number };
  export function tempatAnggaran(level: "campaign" | "adset", id: string, mataUang: string, f?: typeof fetch): Promise<TempatAnggaran>; // melempar AnggaranTidakDidukung
  export class AnggaranTidakDidukung extends Error {}
  // tulis.ts
  export function unggahGambar(adAccountId: string, data: Buffer, f?: typeof fetch): Promise<string>; // hash
  export function buatCreative(adAccountId: string, spec: Record<string, string>, f?: typeof fetch): Promise<string>;
  export function buatIklanPaused(adAccountId: string, a: { nama: string; adsetId: string; creativeId: string }, f?: typeof fetch): Promise<string>;
  export function ubahStatus(id: string, status: "ACTIVE" | "PAUSED" | "ARCHIVED", f?: typeof fetch): Promise<void>;
  export function ubahAnggaranHarian(id: string, nilaiMeta: number, f?: typeof fetch): Promise<void>;
  export function pratinjau(creativeId: string, format: "MOBILE_FEED_STANDARD" | "INSTAGRAM_STORY", f?: typeof fetch): Promise<string>; // src iframe https://www.facebook.com/…
  // creative.ts
  export const CTA_META = ["DONATE_NOW", "LEARN_MORE", "SIGN_UP"] as const;
  export type CtaMeta = (typeof CTA_META)[number];
  export function susunCreative(a: {
    nama: string; pageId: string; igUserId: string; hashFeed: string | null; hashStory: string | null;
    teks: { utama: string; judul: string; deskripsi: string }; url: string; cta: CtaMeta;
  }): Record<string, string>; // field form untuk POST adcreatives (nilai objek di-JSON.stringify)
  ```

- [ ] **Step 1: Tulis tes yang gagal**
  - **`uang.test.ts`:**
    - `offsetMataUang("IDR")` bernilai `1`, `"USD"` bernilai `100`, dan `"idr"` (huruf kecil) bernilai `1`.
    - `keSatuanMeta(50000,"IDR")` bernilai `50000`, dan `keSatuanMeta(12.5,"USD")` bernilai `1250`.
    - `dariSatuanMeta("1250","USD")` bernilai `12.5`.
  - **`tulis.test.ts`** memakai `fetchImpl` palsu yang merekam panggilan:
    - **`postForm`:**
      - memakai `method:"POST"`, header `Authorization: Bearer <token>` dan `Content-Type: application/x-www-form-urlencoded`;
      - body tidak memuat `access_token`;
      - respons 500 **tidak** diulang (fetch dipanggil sekali) dan melempar `MetaApiError`;
      - `{error:{message:"Invalid parameter",code:100}}` melempar `MetaApiError` dengan pesan `"Meta API: Invalid parameter"`.
    - **`unggahGambar`** mengirim `bytes=<base64>` ke `act_<id>/adimages`. Respons `{images:{bytes:{hash:"abc"}}}` menghasilkan `"abc"`. Respons tanpa hash melempar `MetaApiError("Meta API: hash gambar tidak ada di respons")`.
    - **`buatIklanPaused`** mengirim `status=PAUSED`, `adset_id`, `name`, dan `creative={"creative_id":"<id>"}`.
    - **`pratinjau`:**
      - `{data:[{body:"<iframe src=\"https://www.facebook.com/ads/api/preview_iframe.php?d=1&amp;t=2\" width=…></iframe>"}]}` menghasilkan `"https://www.facebook.com/ads/api/preview_iframe.php?d=1&t=2"`;
      - src di host lain melempar galat;
      - `data` kosong melempar galat.
  - **`creative.test.ts`:**
    - **Dua ukuran:**
      - `object_story_spec` = `{"page_id":"P","instagram_user_id":"I"}`;
      - `asset_feed_spec` punya `ad_formats:["SINGLE_IMAGE"]`, `optimization_type:"PLACEMENT"`, dua `images` berlabel `feed` dan `story`, dan dua `asset_customization_rules`:
        - feed: `publisher_platforms:["facebook","instagram"]`, `facebook_positions:["feed"]`, `instagram_positions:["stream"]`, `image_label:{name:"feed"}`;
        - story: `facebook_positions:["story"]`, `instagram_positions:["story"]`, `image_label:{name:"story"}`;
      - `bodies`, `titles`, dan `link_urls` diberi kedua label;
      - `call_to_action_types:["DONATE_NOW"]`;
      - `descriptions` hanya ada bila deskripsi tidak kosong.
    - **Satu ukuran (hanya `hashFeed`):** `object_story_spec.link_data` = `{image_hash, link, message, name, description, call_to_action:{type:"DONATE_NOW",value:{link}}}`, tanpa `asset_feed_spec`.
    - **`igUserId` kosong:** kunci `instagram_user_id` tidak ada.
    - **Tanpa hash sama sekali:** melempar galat.
  - **`objek.test.ts`:**
    - **`bacaKampanyeProgram`** membaca `/?ids=<id,…>&fields=id,name,effective_status,objective,daily_budget,lifetime_budget` dan `<campaignId>/adsets?fields=id,name,effective_status,daily_budget,lifetime_budget,is_dynamic_creative`. Anggaran dikonversi dengan `dariSatuanMeta`. Nilai `"0"` atau tidak ada menjadi `null`.
    - **`kampanyeDari("adset","A1")`** membaca `A1?fields=campaign_id,name,effective_status`. Untuk `"campaign"`, yang dibaca `id,name,effective_status`.
    - **`tempatAnggaran`:**

      | Masukan | Hasil |
      |---|---|
      | adset dengan `daily_budget` dan kampanye tanpa anggaran | `{level:"adset"}` |
      | adset yang kampanyenya punya `daily_budget` | `{level:"campaign", id:<kampanye>}` |
      | campaign tanpa `daily_budget` | `AnggaranTidakDidukung("Kampanye ini memakai anggaran per ad set. Sebutkan ad set-nya.")` |
      | anggaran lifetime di level mana pun | `AnggaranTidakDidukung("Anggaran total (lifetime) tidak bisa diubah dari Difund. Ubah di Ads Manager.")` |

- [ ] **Step 2: Jalankan dan pastikan gagal.** Perintah: `npx vitest run tests/lib/meta`. Hasil: FAIL.
- [ ] **Step 3: Implementasi**
  - `postForm` memakai `fetchImpl` langsung, bukan `fetchWithRetry`. Pembacaan galat disatukan dengan `getJson` lewat helper kecil `bacaRespons`.
  - `tempatAnggaran` membaca adset `fields=name,daily_budget,lifetime_budget,campaign{id,name,daily_budget,lifetime_budget}` atau kampanye `fields=name,daily_budget,lifetime_budget`.
  - `pratinjau` mengurai `src="…"` dengan regex, mendekode `&amp;`, lalu memastikan `new URL(src).origin === "https://www.facebook.com"`.
- [ ] **Step 4: Jalankan tes, `tsc`, dan `lint`.** Hasil: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(meta): klien tulis Graph API, pembaca kampanye/adset, susunan creative"`

---

### Task 3: Aksi Meta — tab, skema, API agen

**Files:**
- Create:
  - `src/lib/aksi/types.ts`
  - `src/lib/aksi/repo.ts`
  - `src/lib/aksi/schema.ts`
  - `src/lib/aksi/validasi.ts`
  - `src/app/api/agen/tugas/[id]/aksi/route.ts`
  - `src/app/api/agen/program/[id]/meta/route.ts`
- Modify:
  - `src/lib/tugas/createRepo.ts` (tambah `aksi: AksiRepo`)
  - `src/lib/tugas/alur.ts` (`Repos.aksi` wajib; syarat pengajuan untuk jenis Meta)
  - `src/app/api/agen/program/[id]/route.ts` (bagian `iklan`)
- Test: `tests/lib/aksi/repo.test.ts`, `tests/lib/aksi/schema.test.ts`, `tests/lib/aksi/validasi.test.ts`, `tests/lib/tugas/alur.test.ts`, `tests/api/agen-aksi.test.ts`, `tests/api/agen-program-meta.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // types.ts
  export const JENIS_AKSI = ["iklan baru", "jeda iklan", "ubah anggaran"] as const;
  export type JenisAksi = (typeof JENIS_AKSI)[number];
  export const STATUS_AKSI = ["rencana", "diproses", "disiapkan", "selesai", "gagal", "diarsipkan"] as const;
  export type StatusAksi = (typeof STATUS_AKSI)[number];
  export type RincianIklanBaru = { kontenTugasId: string; versi: number; adsetId: string; namaIklan: string; urlTujuan: string; cta: CtaMeta };
  export type RincianJeda = { level: Level; targetId: string; alasan: string };
  export type RincianAnggaran = { level: "campaign" | "adset"; targetId: string; anggaranHarianBaru: number; alasan: string };
  export type MetaIds = { hashFeed?: string; hashStory?: string; creativeId?: string; adId?: string };
  export type AksiMeta = { id: string; tugasId: string; programId: string; jenis: JenisAksi;
    rincian: RincianIklanBaru | RincianJeda | RincianAnggaran; meta: MetaIds; status: StatusAksi; pesan: string; dibuat: string; diubah: string };
  // repo.ts
  export class AksiRepo {
    getByTugas(tugasId: string): Promise<AksiMeta | null>;
    simpanRencana(a: Pick<AksiMeta, "tugasId" | "programId" | "jenis" | "rincian">): Promise<AksiMeta>; // timpa baris tugas yang sama: status rencana, meta {}, pesan ""
    ubah(id: string, patch: Partial<Pick<AksiMeta, "meta" | "status" | "pesan">>): Promise<AksiMeta | null>;
  }
  // schema.ts
  export function parseAksiAgen(jenis: JenisAksi, raw: unknown): { ok: true; data: AksiMeta["rincian"] } | { ok: false; error: string };
  // validasi.ts
  export class AksiDitolak extends Error {}
  export type DepsValidasi = { konten: KontenRepo; tugas: TugasRepo; config: ConfigRepo; fetchImpl: typeof fetch };
  export function validasiAksi(d: DepsValidasi, tugas: Tugas, program: Program, rincian: AksiMeta["rincian"]): Promise<void>; // melempar AksiDitolak
  ```

- [ ] **Step 1: Tulis tes yang gagal**
  - **`repo.test.ts`:**
    - `simpanRencana` dua kali untuk tugas yang sama menghasilkan satu baris.
    - Yang kedua mengembalikan status `rencana` dengan `meta` kosong.
    - `id` tetap sama.
    - Baris dengan `rincian_json` rusak diabaikan saat dibaca.
  - **`schema.test.ts`:**
    - **iklan baru:**
      - `versi` bilangan bulat ≥ 1;
      - `namaIklan` 1–200 karakter;
      - `cta` di `CTA_META` (default `DONATE_NOW`);
      - `urlTujuan` opsional dan harus `https:`;
      - `adsetId` dan `kontenTugasId` berupa angka atau teks yang wajib diisi.
    - **jeda:** `level` di `campaign|adset|ad`, `targetId` hanya digit, `alasan` 1–1000 karakter.
    - **anggaran:** `anggaranHarianBaru` bilangan bulat > 0, `level` di `campaign|adset`.
    - Penjaga data pribadi (`memuatDataPribadi`) berlaku untuk `namaIklan` dan `alasan`.
  - **`validasi.test.ts`** memakai deps palsu `{ konten, tugas, config, meta }`:
    - **`iklan baru` ditolak bila:**

      | Kondisi | Pesan |
      |---|---|
      | tugas konten tidak ada atau `programId` beda | `"Tugas konten tidak ditemukan di program ini"` |
      | status tugas konten bukan `disetujui` | `"Konten belum disetujui pemilik"` |
      | `versi` tidak ada di baris konten | `"Versi konten tidak ditemukan"` |
      | program tanpa `metaPageId` | `"Isi ID Page Facebook program di Pengaturan dulu"` |
      | ad set di kampanye yang tidak ada di tab Kampanye program | `"Ad set bukan milik kampanye program ini"` |
      | ad set `is_dynamic_creative` | `"Ad set memakai dynamic creative; pilih ad set lain"` |
      | `urlTujuan` di host lain | `"URL tujuan harus di amalsholeh.com atau URL tujuan program"` |

      Bila `urlTujuan` kosong, nilainya diisi `urlTujuanProgram(program)`.
    - **`jeda iklan` dan `ubah anggaran`:** target di luar kampanye program menghasilkan `"Target bukan milik kampanye program ini"`. Untuk anggaran, galat `AnggaranTidakDidukung` dari `tempatAnggaran` diteruskan sebagai `AksiDitolak` dengan pesan yang sama.
    - **Jenis aksi harus sama dengan jenis tugas.** Tugas `copy` menghasilkan `"Tugas ini bukan tugas Meta"`.
  - **`alur.test.ts`:**
    - **`ubahTugasAgen` ke `menunggu persetujuan` untuk jenis `iklan baru`, `jeda iklan`, atau `ubah anggaran`** tanpa aksi, atau dengan aksi yang `diubah`-nya sebelum revisi terakhir, menghasilkan `AlurTidakBoleh("Kirim aksi dulu lewat POST /api/agen/tugas/<id>/aksi sebelum mengajukan persetujuan")`.
    - **`ubahStatusTugasPemilik(..., "disetujui")` untuk jenis Meta tanpa opsi `{ olehEksekusiMeta: true }`** menghasilkan `AlurTidakBoleh("Tugas Meta disetujui lewat tombol di kartu, bukan tombol Setujui")`.
  - **`agen-aksi.test.ts`:**
    - **`POST`:**
      - 401 tanpa token;
      - 404 tugas tidak ada;
      - 409 bila status tugas `menunggu persetujuan`, `disetujui`, atau `dibatalkan` (`"Aksi hanya bisa dikirim saat tugas antre, dikerjakan, atau revisi"`);
      - 400 dari `AksiDitolak`;
      - 201 berisi aksi.
    - **`GET`** mengembalikan `{aksi: null}` atau aksi.
    - **Tidak ada panggilan `POST` ke graph.facebook.com di rute ini.** Pastikan lewat fetch palsu: semua panggilan ke Meta ber-method `GET`.
  - **`agen-program-meta.test.ts`:**
    - 200 berisi `{mataUang, kampanye: KampanyeMeta[]}`.
    - Program tanpa kampanye menghasilkan `kampanye: []`.
    - Galat Meta menghasilkan 502 `{error:"Meta: <pesan>"}`.
- [ ] **Step 2: Jalankan dan pastikan gagal.** Perintah: `npx vitest run tests/lib/aksi tests/lib/tugas tests/api/agen-aksi.test.ts tests/api/agen-program-meta.test.ts`. Hasil: FAIL.
- [ ] **Step 3: Implementasi**
  - **`AksiRepo`** memakai `TabStore`. "Timpa" berarti `writeRow` ke indeks baris yang sudah ada untuk `tugasId` itu, atau `append` bila belum ada.
  - **`ubahStatusTugasPemilik`** mendapat parameter keempat `opsi?: { olehEksekusiMeta?: boolean; catatan?: string }`. Catatan dipakai di riwayat untuk `disetujui`.
  - **Agen boleh mengirim aksi berkali-kali selama tugas aktif.** Bila aksi lama berstatus `disiapkan` (ada iklan PAUSED), rute menjawab 409 `"Iklan sudah disiapkan di Meta; tunggu keputusan pemilik"`. Keadaan ini tidak seharusnya terjadi, karena revisi selalu mengarsipkan dulu.
  - **Detail program** (`/api/agen/program/<id>`) mendapat bagian baru:
    ```ts
    iklan: { siap: boolean; alasan: string; pageId: string; igUserId: string; urlTujuan: string }
    ```
    `siap` = `metaPageId !== "" && kampanye.length > 0`.
- [ ] **Step 4: Jalankan tes, `tsc`, dan `lint`.** Hasil: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(aksi): tab AksiMeta, validasi target milik program, API agen aksi dan meta program"`

---

### Task 4: Eksekusi aksi oleh pemilik

**Files:**
- Create: `src/lib/aksi/jalankan.ts`, `src/app/(admin)/tugas/aksi-actions.ts`
- Modify:
  - `src/lib/config/types.ts` (`LogEntry.jenis` ditambah `"meta"`)
  - `src/app/(admin)/tugas/actions.ts` (revisi dan batal untuk iklan PAUSED)
  - tempat label `jenis` Log ditampilkan di beranda, bila ada
- Test: `tests/lib/aksi/jalankan.test.ts`, `tests/app/aksi-actions.test.ts`, `tests/app/tugas-actions.test.ts`

**Interfaces:**
- Consumes: Task 2 (`tulis.ts`, `objek.ts`, `creative.ts`, `uang.ts`), Task 3 (`AksiRepo`, `validasiAksi`), `DriveGateway.unduh`, `KontenRepo.list`
- Produces:
  ```ts
  export type DepsJalankan = { repos: Repos & { config: ConfigRepo }; drive: DriveGateway; fetchImpl: typeof fetch; now: () => Date };
  export function siapkanIklan(d: DepsJalankan, tugasId: string): Promise<AksiMeta>;  // → disiapkan | gagal
  export function tayangkanIklan(d: DepsJalankan, tugasId: string): Promise<AksiMeta>; // → selesai + tugas disetujui
  export function jalankanAksi(d: DepsJalankan, tugasId: string): Promise<AksiMeta>;   // jeda/anggaran → selesai + tugas disetujui
  export function arsipkanBilaPerlu(d: DepsJalankan, tugasId: string): Promise<void>;  // disiapkan → ARCHIVED → diarsipkan; galat dilempar
  // aksi-actions.ts (use server, isOwner)
  export function siapkanDiMeta(tugasId: string): Promise<ActionResult>;
  export function tayangkan(tugasId: string): Promise<ActionResult>;
  export function setujuiDanJalankan(tugasId: string): Promise<ActionResult>;
  ```

- [ ] **Step 1: Tulis tes yang gagal** (`jalankan.test.ts`, dengan fake Sheets, fake Drive, dan fetch Meta palsu yang merekam panggilan)
  - **`siapkanIklan` sukses dua ukuran:**
    - urutan panggilan: `adimages` ×2, `adcreatives` ×1 (berisi `asset_feed_spec`), `ads` ×1 (`status=PAUSED`);
    - aksi `disiapkan` dengan `meta = {hashFeed, hashStory, creativeId, adId}`;
    - status tugas tetap `menunggu persetujuan`.
  - **`siapkanIklan` dilanjutkan:**
    - aksi `gagal` dengan `meta={hashFeed:"h1",hashStory:"h2"}`: tidak ada panggilan `adimages`, ada `adcreatives` dan `ads`;
    - aksi dengan `creativeId` dan tanpa `adId`: hanya `ads`.
  - **`siapkanIklan` gagal di creative:**
    - aksi `gagal`;
    - `pesan` = `"Meta API: Invalid parameter"`;
    - hash tersimpan;
    - satu entri Log `{jenis:"meta", status:"gagal", programId}` berisi judul tugas dan pesan.
  - **Kunci:**
    - aksi `diproses` dengan `diubah` 30 detik lalu menghasilkan `AlurTidakBoleh("Sedang diproses, tunggu sebentar")` tanpa panggilan fetch;
    - `diubah` 200 detik lalu: kunci diambil alih dan proses berjalan.
  - **Pemeriksaan ulang saat eksekusi:** `validasiAksi` dipanggil lagi. Tugas konten yang kini `revisi` menghasilkan aksi `gagal` dengan pesan `"Konten belum disetujui pemilik"`, tanpa panggilan tulis ke Meta.
  - **Status yang salah:**
    - `siapkanIklan` saat tugas bukan `menunggu persetujuan`, atau aksi `disiapkan`/`selesai`, menghasilkan `AlurTidakBoleh`;
    - `tayangkanIklan` saat aksi bukan `disiapkan` menghasilkan `AlurTidakBoleh("Siapkan iklan di Meta dulu")`.
  - **`tayangkanIklan`:**
    - satu `POST <adId>` `status=ACTIVE`;
    - aksi `selesai`;
    - tugas `disetujui`;
    - riwayat berisi catatan `"Iklan ditayangkan (ID <adId>)"`.
  - **`jalankanAksi` jeda:** `POST <targetId>` `status=PAUSED`, lalu aksi `selesai`, tugas `disetujui`, catatan `"Dijeda: <nama target>"`.
  - **`jalankanAksi` anggaran** (IDR, adset dengan kampanye CBO):
    - `POST <campaignId>` `daily_budget=75000`;
    - catatan `"Anggaran harian <nama>: Rp50.000 → Rp75.000"`, memakai `rupiah()` dari `src/lib/format.ts`.
  - **`arsipkanBilaPerlu`:**
    - aksi `disiapkan`: `POST <adId>` `status=ARCHIVED` dan aksi `diarsipkan`;
    - aksi lain: tidak ada panggilan.
  - **`tugas-actions.test.ts`:**
    - `mintaRevisiTugas` dan `batalkanTugas` pada tugas `iklan baru` dengan aksi `disiapkan` memanggil pengarsipan dulu;
    - bila pengarsipan melempar, hasilnya `{ok:false, error:"Gagal mengarsipkan iklan di Meta: …"}` dan status tugas tidak berubah.
  - **`aksi-actions.test.ts`:** tanpa sesi pemilik, hasilnya `{ok:false,error:"Belum login"}` dan tidak ada panggilan Meta.
- [ ] **Step 2: Jalankan dan pastikan gagal.** Hasil: FAIL.
- [ ] **Step 3: Implementasi**
  - **Alur `siapkanIklan`:**
    1. Baca tugas, aksi, dan program.
    2. Pasang kunci: `ubah(status:"diproses")`.
    3. Jalankan `validasiAksi`.
    4. Ambil baris konten versi yang dikunci. Gambar 1080x1080 menjadi feed dan 1080x1920 menjadi story; bila ada beberapa gambar dengan ukuran sama, pakai yang `namaFile`-nya paling awal.
    5. Untuk tiap hash yang belum ada: `drive.unduh` lalu `unggahGambar`, dan `ubah(meta)` segera setelah tiap langkah.
    6. Bila creative belum ada: `susunCreative` lalu `buatCreative`, simpan.
    7. Bila iklan belum ada: `buatIklanPaused`, simpan.
    8. `ubah(status:"disiapkan")`.

    Galat apa pun setelah kunci dipasang: `ubah(status:"gagal", pesan: safeMessage(e))`, lalu `config.appendLog` dengan `jenis:"meta"`, `tanggalMulai` dan `tanggalSelesai` hari ini (WIB), lalu kembalikan aksi tanpa melempar. `AlurTidakBoleh` sebelum kunci dipasang dilempar biasa.
  - **Server action** mengikuti pola `jalankan()` di `tugas/actions.ts`, lalu `revalidatePath` untuk `/tugas`, `/tugas/<id>`, dan `/`.
- [ ] **Step 4: Jalankan tes, `tsc`, dan `lint`.** Hasil: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(aksi): siapkan PAUSED bertahap, tayangkan, jeda, ubah anggaran, arsip saat revisi"`

---

### Task 5: Kartu persetujuan Meta

**Files:**
- Create: `src/components/tugas/KartuMeta.tsx` (client), `src/lib/aksi/kartu.ts`
- Modify:
  - `src/components/tugas/TugasView.tsx`: hapus kalimat "tersedia di langkah berikutnya"; untuk jenis Meta, tampilkan `KartuMeta` dan sembunyikan tombol "Setujui" biasa di `PersetujuanForm`
  - `src/components/tugas/PersetujuanForm.tsx`: prop `tanpaSetujui?: boolean`
  - `src/app/(admin)/tugas/[id]/page.tsx`
- Test: `tests/lib/aksi/kartu.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type KartuMetaData =
    | { jenis: "iklan baru"; aksi: AksiMeta | null; paket: VersiPaket | null; adset: { nama: string; status: string; kampanye: string } | null;
        page: string; instagram: string; url: string; cta: CtaMeta; pratinjau: { feed?: string; story?: string }; galat: string[] }
    | { jenis: "jeda iklan"; aksi: AksiMeta | null; target: { nama: string; status: string } | null; galat: string[] }
    | { jenis: "ubah anggaran"; aksi: AksiMeta | null; tempat: TempatAnggaran | null; usulan: number; mataUang: string; sisaBudgetProgram: number | null; galat: string[] };
  export type DepsKartu = DepsValidasi & { aksi: AksiRepo; sheets: SheetsGateway }; // sheets untuk bacaBiayaSejak
  export function susunKartuMeta(d: DepsKartu, tugas: Tugas, program: Program): Promise<KartuMetaData>; // fail-soft: galat Meta masuk ke `galat`, tidak melempar
  ```

- [ ] **Step 1: Tulis tes yang gagal** (`kartu.test.ts`)
  - **iklan baru dengan aksi `rencana`:**
    - `paket` = versi yang dikunci (bukan versi terbaru bila berbeda);
    - `adset.nama` dari Meta;
    - `pratinjau` kosong, karena belum ada creative.
  - **iklan baru dengan aksi `disiapkan`:**
    - `pratinjau.feed` dari `MOBILE_FEED_STANDARD`;
    - `pratinjau.story` dari `INSTAGRAM_STORY` hanya bila ada `hashStory`.
  - **Meta galat saat membaca ad set:** `adset: null` dan `galat` berisi pesan. Fungsi tidak melempar.
  - **ubah anggaran:**
    - `tempat` dari `tempatAnggaran`, dan `usulan` dari rincian;
    - `sisaBudgetProgram` dari `hitungBudget` bila budget program terisi, dan `null` bila tidak.
  - **Tanpa aksi:** `aksi: null` dan `galat` kosong.
- [ ] **Step 2: Jalankan dan pastikan gagal.** Hasil: FAIL.
- [ ] **Step 3: Implementasi `KartuMeta`**
  - **Isi kartu menurut status aksi:**

    | Status aksi | Isi kartu |
    |---|---|
    | belum ada aksi | "Agen belum menyiapkan rincian aksi." |
    | `rencana` atau `gagal`, iklan baru | Gambar dan teks dari paket versi yang dikunci (pakai ulang `PaketKonten` untuk satu versi), ad set dan kampanye, Page, Instagram, URL tujuan, CTA. Tombol utama **"Siapkan di Meta"**. Bila `gagal`, `ErrorBox` berisi `pesan` dan tombolnya bernama **"Coba lagi"**. |
    | `disiapkan` | Pratinjau dari Meta dalam `<iframe>` (feed 540×690 dan story 320×570 di layar lebar; bertumpuk di layar kecil), dengan `sandbox="allow-scripts allow-same-origin allow-popups"`, `referrerPolicy="no-referrer"`, dan `title` yang jelas. Teks "Iklan sudah dibuat di Meta dengan status PAUSED (belum tayang)." Tombol utama **"Tayangkan"**, dengan `window.confirm("Tayangkan iklan ini sekarang? Iklan mulai memakai anggaran.")`. |
    | jeda atau anggaran, `rencana` atau `gagal` | Nama target dan statusnya, alasan dari agen. Untuk anggaran: "Anggaran harian sekarang Rp X → usulan Rp Y (selisih ±Rp Z per hari)", plus "Sisa budget program: Rp S" bila ada. Tombol **"Setujui & jalankan"** dengan konfirmasi. |
    | `selesai` atau `diarsipkan` | Ringkasan dan ID objek Meta. |

  - Tombol dikunci dengan pola `sibuk` dan `useTransition`, sama seperti `PersetujuanForm`.
  - **"Minta revisi" dan "Batalkan"** tetap dari `PersetujuanForm`. Untuk aksi `disiapkan`, teks konfirmasinya ditambah "Iklan PAUSED di Meta akan diarsipkan."
- [ ] **Step 4: Jalankan tes, `tsc`, `lint`, dan `npm run build`.** Lalu periksa halaman lewat build lokal dengan data palsu, atau dengan membaca kode bila tidak ada akses ke Meta. Hasil: PASS.
- [ ] **Step 5: Commit:** `git commit -m "feat(tugas): kartu persetujuan Meta dengan pratinjau dan tombol siapkan/tayangkan/jalankan"`

---

### Task 6: Panduan agen

**Files:**
- Modify: `src/lib/agen/panduan.ts`
- Test: `tests/api/agen-panduan.test.ts`

- [ ] **Step 1: Tulis tes yang gagal.** Panduan memuat:
  - `GET /api/agen/program/<id>/meta`;
  - `POST /api/agen/tugas/<id>/aksi`;
  - contoh JSON ketiga jenis aksi;
  - kalimat "Agen tidak pernah mengubah Meta";
  - tidak lagi memuat "belum didukung pada tahap ini" untuk jenis Meta.
- [ ] **Step 2: Implementasi**, dengan isi berikut:
  - **Peran `pengelola iklan` aktif.**
  - **Bagian baru "Menyiapkan aksi Meta":**
    1. **Iklan baru:**
       - Kerjakan hanya bila ada tugas `konten gambar` di keputusan yang sama yang sudah `disetujui`. Bila belum, biarkan tugas `antre` dan sebut di akhir sesi.
       - Pilih ad set dari `GET …/meta`: aktif, bukan dynamic creative, sesuai segmen di brief.
       - `namaIklan` berpola `<Program> · <segmen> · v<versi>`.
       - Kirim aksi, isi `hasil` dengan alasan pemilihan ad set, lalu ajukan `menunggu persetujuan`.
    2. **Jeda iklan:** target dan alasan dari laporan (angka frekuensi, CPR, atau tren), lalu kirim aksi dan ajukan.
    3. **Ubah anggaran:**
       - sebut ad set atau kampanye;
       - `anggaranHarianBaru` dalam rupiah penuh;
       - jangan mengusulkan perubahan lebih dari 30% sekaligus kecuali keputusan rapat menyebut angkanya;
       - tulis alasan dengan angka.
    4. **Galat:**
       - 400 berarti perbaiki rincian sesuai pesan;
       - 409 berarti jangan diulang, sebut di akhir sesi;
       - 502 dari `…/meta` berarti coba sekali lagi di putaran berikutnya.
  - **Rencana keputusan.** Bila keputusan memerlukan iklan baru, buat sub-tugas `iklan baru` (peran `pengelola iklan`) **setelah** sub-tugas `konten gambar`.
  - **Contoh JSON:**
    ```json
    { "kontenTugasId": "tgs_1a2b3c4d", "versi": 2, "adsetId": "120250495092020339", "namaIklan": "Sedekah Subuh · Perempuan 35–54 · v2", "cta": "DONATE_NOW" }
    { "level": "ad", "targetId": "120250495092020400", "alasan": "Frekuensi 4,1 dan CPR naik 38% dalam 7 hari." }
    { "level": "adset", "targetId": "120250495092020339", "anggaranHarianBaru": 75000, "alasan": "CPR Rp6.200, 25% di bawah rata-rata program." }
    ```
- [ ] **Step 3: Jalankan tes.** Hasil: PASS.
- [ ] **Step 4: Commit:** `git commit -m "docs(agen): panduan pengelola iklan untuk aksi Meta"`

---

### Task 7: Dokumen pemilik dan spesifikasi

**Files:**
- Create: `docs/langkah-5-pemilik.md`
- Modify: `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md` (6.6, 7, dan 8: keputusan di tabel atas, kolom N–P, tab `AksiMeta`), `docs/setup.md` (bagian Meta: izin token)

- [ ] **Step 1: Tulis `docs/langkah-5-pemilik.md`**, berisi langkah bernomor:
  1. **Token System User Meta.**
     - Izin yang dibutuhkan: `ads_management`, `ads_read`, `pages_read_engagement`, `pages_show_list`, `business_management`.
     - Di Business Settings, beri System User akses ke **Page** program (tugas "Create ads" / "Advertise") dan ke **akun Instagram** program.
     - Bila token dibuat ulang, ganti `META_ACCESS_TOKEN` di Coolify lalu Redeploy.
  2. **Isi ID Page dan ID akun Instagram** di Pengaturan, beserta cara menemukannya. URL tujuan opsional.
  3. **Periksa blok "Akses Meta" di Pengaturan:** ketiganya harus terisi tanpa galat.
  4. **Alur pemakaian:**
     1. setujui konten;
     2. agen menyiapkan iklan baru;
     3. buka kartu → "Siapkan di Meta" → periksa pratinjau → "Tayangkan".
  5. **Catatan:**
     - iklan pertama sebaiknya di ad set yang anggarannya kecil;
     - periksa di Ads Manager bahwa gambar feed dan story tampil di tempat yang benar;
     - bila Meta menolak creative dua ukuran, laporkan pesannya.
- [ ] **Step 2: Perbarui spesifikasi dan `setup.md`.**
- [ ] **Step 3: Commit:** `git commit -m "docs: langkah 5 untuk pemilik dan pembaruan spesifikasi"`

---

## Setelah semua task

- Jalankan `npm test`, `npx tsc --noEmit`, `npm run lint`, dan `npm run build`. Hasil: semua PASS.
- **Uji nyata pertama dilakukan bersama pemilik** setelah deploy, pada satu iklan di ad set beranggaran kecil:
  1. "Siapkan di Meta";
  2. periksa pratinjau feed dan story;
  3. periksa di Ads Manager bahwa iklan berstatus PAUSED dengan gambar yang benar per penempatan;
  4. baru "Tayangkan".

  Placement asset customization belum bisa diuji di sini karena token Meta hanya ada di server pemilik. Uji nyata ini yang memastikannya.
