# Langkah 1: Bahan Analisis Iklan — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Halaman Data iklan menampilkan bahan analisis lengkap per program: konten iklan beserta metriknya, kelelahan kreatif, audiens, waktu, riwayat perubahan, dan ringkasan donasi. Bahan yang sama tersedia untuk Claude lewat `GET /api/agen/bahan` dan `GET /api/agen/program` dengan token agen.

**Architecture:**
- Pengambil data Meta baru di `src/lib/meta/` memakai helper Graph yang dipindah dari `insights.ts`.
- Logika murni (metrik, kelelahan, segmen, label) ada di `src/lib/analysis/`. Satu orkestrator `loadBahan` menggabungkan semuanya.
- Tiap bagian gagal sendiri-sendiri, jadi satu bagian error tidak menjatuhkan bagian lain.
- Halaman memuat bagian ini lewat `Suspense`, supaya KPI dari spreadsheet tetap tampil cepat.
- Route API agen memanggil `loadBahan` yang sama.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript strict, Tailwind v4, recharts, zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-ruang-kerja-agen-design.md` (bagian 6.1, 6.2 "API agen", 7, 8 langkah 1).

## Global Constraints

- Semua teks antarmuka berbahasa Indonesia. Zona waktu bisnis `Asia/Jakarta`.
- Hanya membaca dari Meta. Tidak ada panggilan yang mengubah kampanye, ad set, atau iklan.
- Tidak boleh ada data pribadi donatur. Semua isi bahan adalah agregat dari Meta dan spreadsheet program.
- Token dan kunci hanya lewat environment variable. Tidak pernah di-commit, ditulis ke Sheets, dicetak di log, atau ikut dalam respons API. Pesan error yang ditampilkan atau dikirim selalu lewat `safeMessage`.
- Iklan dipilih dari kampanye program di tab Kampanye (`repo.listKampanye(programId)`). Tidak ada kampanye berarti bagian Meta kosong dan tidak ada panggilan ke Meta.
- Result = jumlah action bertipe `program.metaResultActionType`.
- Pembagian dengan nol menghasilkan `null` dan ditampilkan "–", bukan 0 atau error. Pakai `bagi()` dari `src/lib/format.ts`.
- Rumus metrik:
  - CTR = klik tautan ÷ tayangan.
  - CPC = spend ÷ klik tautan.
  - Biaya per result = spend ÷ result.
  - Hook rate = putar 3 detik (action `video_view`) ÷ tayangan.
  - Hold rate = ThruPlay (`video_thruplay_watched_actions`) ÷ putar 3 detik.
  - Hook dan hold `null` untuk iklan non-video, yaitu tanpa `video_id` di creative dan putar 3 detik = 0.
- Kelelahan:
  - Jendela "baru" = 7 hari berakhir di `until`. Jendela "sebelumnya" = 7 hari sebelum itu.
  - Iklan ditandai lelah bila semua syarat terpenuhi:
    - frekuensi jendela baru > `3`;
    - tayangan jendela baru ≥ `1000`;
    - CTR jendela sebelumnya > 0;
    - (CTR sebelumnya − CTR baru) ÷ CTR sebelumnya ≥ `0.2`.
  - Ambang disimpan sebagai konstanta yang diekspor.
- Rentang API: format `YYYY-MM-DD`, `dari ≤ sampai`, maksimal 93 hari, `sampai` tidak boleh setelah kemarin (WIB). Default kalau tidak diisi: 30 hari berakhir kemarin.
- `AGENT_TOKEN` opsional di skema env. Bila diisi, minimal 32 karakter.
  - Kalau kosong: semua `/api/agen/*` membalas 503 `{"error":"API agen belum diaktifkan"}`.
  - Token salah atau tidak ada: 401 `{"error":"Tidak diizinkan"}`.
  - Perbandingan memakai `timingSafeEqual`.
- `/api/agen/*` dikecualikan dari login Google di `src/middleware.ts`.
- Cache hasil `loadBahan` di memori 10 menit per `programId|since|until`. Hasil yang punya bagian gagal tidak di-cache.

## Review Focus

1. **Program tanpa kampanye di tab Kampanye.** Halaman menampilkan "Belum ada kampanye untuk program ini" di bagian Meta, tanpa panggilan Meta. API membalas 200 dengan bagian kosong. → tes di Task 4.
2. **Satu panggilan Meta gagal** (misalnya izin breakdown provinsi ditolak, atau token kedaluwarsa di tengah jalan). Bagian lain tetap terisi. Bagian yang gagal membawa pesan yang sudah disaring `safeMessage`, tanpa token. → tes di Task 4.
3. **Iklan gambar di antara iklan video.** Hook dan hold harus "–", bukan "0%". Iklan dengan tayangan 0 punya CTR `null`. → tes di Task 3.
4. **Lebih dari 50 iklan.** Creative diambil per kelompok 50 id. Semua iklan mendapat creative-nya. → tes di Task 1.
5. **Token agen dengan panjang sama tapi isi beda, atau `AGENT_TOKEN` belum diisi.** Masing-masing 401 dan 503, dan `loadBahan` tidak dipanggil. Rentang tidak sah (terbalik, > 93 hari, setelah kemarin, format salah) atau program tidak dikenal membalas 400 atau 404. → tes di Task 5.

---

### Task 1: Helper Graph bersama dan data iklan per iklan

**Files:**
- Create: `src/lib/meta/graph.ts`
- Modify: `src/lib/meta/insights.ts` (pindahkan helper; perilaku tidak berubah)
- Create: `src/lib/meta/ads.ts`
- Create: `tests/fixtures/meta-ads.json`
- Test: `tests/lib/meta/ads.test.ts` (`tests/lib/meta/insights.test.ts` harus tetap lulus tanpa diubah)

**Interfaces:**
- Produces (`graph.ts`):
  - `MetaApiError` (dipindah; `insights.ts` mengekspornya ulang supaya import lama tetap jalan)
  - `num(v: unknown): number`
  - `sumAction(list: Action[] | undefined, type: string): number`
  - `type Action = { action_type?: string; value?: string }`
  - `getJson(url: string, fetchImpl: typeof fetch): Promise<unknown>`
  - `getAll<T>(url: string, fetchImpl: typeof fetch): Promise<T[]>`
  - `actUrl(adAccountId: string, edge: string, params: Record<string,string>): string` (pengganti `baseUrl`)
  - `graphUrl(path: string, params: Record<string,string>): string` (untuk `/?ids=` dan objek tunggal)
  - `campaignFilter(ids: string[], field?: string): string`
- Produces (`ads.ts`):
  ```ts
  export type AdPerf = {
    adId: string; adName: string; adsetName: string; campaignName: string;
    spend: number; reach: number; impressions: number; frequency: number;
    linkClicks: number; result: number; resultValue: number;
    plays3s: number; thruplays: number;
    qualityRanking: string; engagementRanking: string; conversionRanking: string;
  };
  export type AdCreative = {
    adId: string; status: string; thumbnailUrl: string; imageUrl: string;
    body: string; title: string; cta: string; videoId: string;
  };
  export type AdDaily = {
    adId: string; date: ISODate; spend: number; impressions: number;
    linkClicks: number; frequency: number; result: number;
  };
  type AdArgs = { adAccountId: string; campaignIds: string[]; resultActionType: string; since: ISODate; until: ISODate };
  export function fetchAdPerf(args: AdArgs, fetchImpl?: typeof fetch): Promise<AdPerf[]>;
  export function fetchAdDaily(args: AdArgs & { adIds: string[] }, fetchImpl?: typeof fetch): Promise<AdDaily[]>;
  export function fetchAdCreatives(adIds: string[], fetchImpl?: typeof fetch): Promise<Map<string, AdCreative>>;
  ```

- [ ] **Step 1: Buat fixture `tests/fixtures/meta-ads.json`**

Isinya cukup untuk tes berikut:
- `perf`: dua halaman insights level `ad`. Halaman 1 punya `paging.next` ke graph.facebook.com.
  - Iklan `A1` (video): `actions` berisi `video_view` 500 dan `purchase` 4. `video_thruplay_watched_actions` = `[{action_type:"video_view", value:"120"}]`. `quality_ranking` = `"ABOVE_AVERAGE"`.
  - Iklan `A2` (gambar): tanpa `video_view`. `quality_ranking` = `"BELOW_AVERAGE_20"`.
- `creatives`: respons `/?ids=A1,A2`, berupa objek berkunci id. Masing-masing berisi `effective_status` dan `creative{thumbnail_url,image_url,body,title,call_to_action_type,video_id}`. Hanya `A1` yang punya `video_id`.

- [ ] **Step 2: Tulis tes yang gagal di `tests/lib/meta/ads.test.ts`**

Pakai pola setup env dan `json()` dari `tests/lib/meta/insights.test.ts`.

```ts
it("fetchAdPerf memetakan baris level ad, mengikuti paging, dan memakai filter kampanye", async () => {
  const spy = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(json(fx.perf[0])).mockResolvedValueOnce(json(fx.perf[1]));
  const rows = await fetchAdPerf(args, spy);
  const url = new URL(spy.mock.calls[0][0] as string);
  expect(url.pathname).toBe("/v23.0/act_123/insights");
  expect(url.searchParams.get("level")).toBe("ad");
  expect(url.searchParams.get("filtering")).toContain('"campaign.id"');
  const a1 = rows.find((r) => r.adId === "A1")!;
  expect(a1).toMatchObject({ result: 4, plays3s: 500, thruplays: 120, qualityRanking: "ABOVE_AVERAGE" });
  expect(rows.find((r) => r.adId === "A2")!.plays3s).toBe(0);
});
it("fetchAdPerf tanpa kampanye tidak memanggil Meta", async () => {
  const spy = vi.fn<typeof fetch>();
  expect(await fetchAdPerf({ ...args, campaignIds: [] }, spy)).toEqual([]);
  expect(spy).not.toHaveBeenCalled();
});
it("fetchAdCreatives memecah 120 id menjadi 3 permintaan (50, 50, 20) dan menggabungkan hasil", async () => {
  // respons palsu: tiap permintaan membalas objek berkunci id yang diminta
  ...
  expect(spy).toHaveBeenCalledTimes(3);
  expect(map.size).toBe(120);
});
it("fetchAdCreatives memetakan field creative; video_id kosong untuk iklan gambar", async () => {
  ...
  expect(map.get("A1")).toMatchObject({ status: "ACTIVE", videoId: "V1", cta: "DONATE_NOW" });
  expect(map.get("A2")!.videoId).toBe("");
});
it("fetchAdDaily memakai time_increment=1 dan filter ad.id", async () => {
  ...
  expect(url.searchParams.get("time_increment")).toBe("1");
  expect(url.searchParams.get("filtering")).toContain('"ad.id"');
});
it("galat Meta dilempar sebagai MetaApiError", async () => { ... });
```

- [ ] **Step 3: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/meta/ads.test.ts`
Expected: FAIL (modul `ads` belum ada)

- [ ] **Step 4: Pindahkan helper ke `graph.ts`, lalu tulis `ads.ts`**

`fetchAdPerf` fields:
```
ad_id,ad_name,adset_name,campaign_name,spend,reach,impressions,frequency,inline_link_clicks,actions,action_values,video_thruplay_watched_actions,quality_ranking,engagement_rate_ranking,conversion_rate_ranking
```
`limit=200`.

`fetchAdCreatives` memanggil:
```
graphUrl("", { ids: "<≤50 id dipisah koma>", fields: "effective_status,creative{thumbnail_url,image_url,body,title,call_to_action_type,video_id}" })
```
Untuk `adIds` kosong, kembalikan `Map` kosong tanpa memanggil Meta.

`fetchAdDaily` memakai `level=ad`, `time_increment=1`, filter `ad.id IN adIds`, dan fields:
```
ad_id,spend,impressions,inline_link_clicks,frequency,actions
```

- [ ] **Step 5: Jalankan tes Meta**

Run: `npx vitest run tests/lib/meta`
Expected: PASS. `insights.test.ts` tetap lulus tanpa perubahan.

- [ ] **Step 6: Commit**

```bash
git add src/lib/meta tests/lib/meta/ads.test.ts tests/fixtures/meta-ads.json
git commit -m "feat(meta): data per iklan, creative, dan harian per iklan"
```

### Task 2: Breakdown audiens/waktu dan riwayat aktivitas

**Files:**
- Create: `src/lib/meta/breakdowns.ts`
- Test: `tests/lib/meta/breakdowns.test.ts`

**Interfaces:**
- Consumes: `graph.ts` dari Task 1
- Produces:
  ```ts
  export type BreakdownKind = "usiaGender" | "penempatan" | "provinsi" | "jam";
  export const BREAKDOWN_PARAM: Record<BreakdownKind, string> = {
    usiaGender: "age,gender",
    penempatan: "publisher_platform,platform_position",
    provinsi: "region",
    jam: "hourly_stats_aggregated_by_advertiser_time_zone",
  };
  export type BreakdownRow = { keys: Record<string, string>; spend: number; impressions: number; linkClicks: number; result: number };
  export function fetchBreakdown(
    args: { adAccountId: string; campaignIds: string[]; resultActionType: string; since: ISODate; until: ISODate },
    kind: BreakdownKind, fetchImpl?: typeof fetch): Promise<BreakdownRow[]>;
  export type Activity = { time: string; type: string; label: string; objectName: string; objectType: string };
  export function fetchActivities(
    args: { adAccountId: string; since: ISODate; until: ISODate }, fetchImpl?: typeof fetch): Promise<Activity[]>;
  ```

- [ ] **Step 1: Tulis tes yang gagal**

```ts
it("fetchBreakdown jam: level account, parameter breakdowns benar, keys berisi nilai breakdown", async () => {
  // respons: [{ hourly_stats_aggregated_by_advertiser_time_zone: "09:00:00 - 09:59:59", spend: "1000", impressions: "50", inline_link_clicks: "2", actions: [{action_type:"purchase", value:"1"}] }]
  const rows = await fetchBreakdown(args, "jam", spy);
  const url = new URL(spy.mock.calls[0][0] as string);
  expect(url.searchParams.get("level")).toBe("account");
  expect(url.searchParams.get("breakdowns")).toBe("hourly_stats_aggregated_by_advertiser_time_zone");
  expect(rows[0]).toEqual({ keys: { hourly_stats_aggregated_by_advertiser_time_zone: "09:00:00 - 09:59:59" }, spend: 1000, impressions: 50, linkClicks: 2, result: 1 });
});
it("fetchBreakdown usiaGender menyimpan dua kunci age dan gender", async () => { ... expect(rows[0].keys).toEqual({ age: "35-44", gender: "female" }); });
it("fetchBreakdown tanpa kampanye tidak memanggil Meta", async () => { ... });
it("fetchActivities mengirim since/until sebagai detik Unix WIB dan memetakan event", async () => {
  // since 2026-12-01 → 2026-11-30T17:00:00Z; until 2026-12-07 → akhir hari WIB 2026-12-07T16:59:59Z
  expect(url.searchParams.get("since")).toBe(String(Date.UTC(2026, 10, 30, 17) / 1000));
  expect(url.searchParams.get("until")).toBe(String(Date.UTC(2026, 11, 7, 16, 59, 59) / 1000));
  expect(list[0]).toEqual({ time: "2026-12-03T02:15:00+0000", type: "update_ad_set_budget", label: "Anggaran ad set diubah", objectName: "Adset X", objectType: "ADSET" });
});
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/meta/breakdowns.test.ts`
Expected: FAIL

- [ ] **Step 3: Tulis `breakdowns.ts`**

`fetchBreakdown`:
- fields `spend,impressions,inline_link_clicks,actions`;
- filter kampanye seperti `fetchDailyMeta`;
- `keys` diambil dari kolom yang namanya ada di `BREAKDOWN_PARAM[kind].split(",")`.

`fetchActivities`:
- edge `activities`, fields `event_type,event_time,translated_event_type,object_name,object_type`, `limit=100`;
- **hanya halaman pertama** (100 terbaru);
- `label` = `translated_event_type`, atau `event_type` kalau kosong;
- riwayat mencakup seluruh akun iklan, tidak disaring per kampanye.

- [ ] **Step 4: Jalankan tes**

Run: `npx vitest run tests/lib/meta`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/meta/breakdowns.ts tests/lib/meta/breakdowns.test.ts
git commit -m "feat(meta): breakdown audiens, jam, dan riwayat aktivitas akun"
```

### Task 3: Logika analisis murni

**Files:**
- Modify: `src/lib/dates.ts` (tambah `addDays`)
- Create: `src/lib/analysis/metrics.ts`, `src/lib/analysis/fatigue.ts`, `src/lib/analysis/segments.ts`, `src/lib/analysis/labels.ts`
- Test: `tests/lib/analysis/metrics.test.ts`, `fatigue.test.ts`, `segments.test.ts`, `labels.test.ts`; tambah kasus di `tests/lib/dates.test.ts`

**Interfaces:**
- Consumes: `AdPerf`, `AdCreative`, `AdDaily` (Task 1); `BreakdownRow`, `BreakdownKind` (Task 2); `DailyMeta` (`insights.ts`)
- Produces:
  ```ts
  // dates.ts
  export function addDays(date: ISODate, n: number): ISODate;
  // metrics.ts
  export type AdMetrics = { ctr: number | null; cpc: number | null; costPerResult: number | null; hookRate: number | null; holdRate: number | null };
  export function adMetrics(p: AdPerf, c?: AdCreative): AdMetrics;
  // fatigue.ts
  export const FATIGUE_MIN_FREQUENCY = 3;
  export const FATIGUE_CTR_DROP = 0.2;
  export const FATIGUE_MIN_IMPRESSIONS = 1000;
  export function fatigueWindows(until: ISODate): { recent: { since: ISODate; until: ISODate }; previous: { since: ISODate; until: ISODate } };
  export type FatigueCheck = { lelah: boolean; frekuensi: number; ctrBaru: number | null; ctrSebelumnya: number | null; turun: number | null };
  export function checkFatigue(recent: AdPerf | undefined, previous: AdPerf | undefined): FatigueCheck;
  // segments.ts
  export type Segmen = { label: string; spend: number; impressions: number; linkClicks: number; result: number; ctr: number | null; costPerResult: number | null };
  export function toSegments(kind: BreakdownKind, rows: BreakdownRow[]): Segmen[];
  export function weekdaySegments(days: DailyMeta[]): Segmen[];
  // labels.ts
  export function rankingLabel(v: string): string;
  export function genderLabel(v: string): string;
  export function placementLabel(platform: string, position: string): string;
  export function ctaLabel(v: string): string;
  ```

- [ ] **Step 1: Tulis tes yang gagal**

```ts
// dates
expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
expect(addDays("2026-02-28", 1)).toBe("2026-03-01");

// metrics
const base = { impressions: 2000, linkClicks: 40, spend: 200000, result: 4, plays3s: 500, thruplays: 120 } as AdPerf;
expect(adMetrics(base, { videoId: "V1" } as AdCreative)).toEqual({ ctr: 0.02, cpc: 5000, costPerResult: 50000, hookRate: 0.25, holdRate: 0.24 });
expect(adMetrics({ ...base, plays3s: 0, thruplays: 0 }, { videoId: "" } as AdCreative)).toMatchObject({ hookRate: null, holdRate: null });
expect(adMetrics({ ...base, impressions: 0, linkClicks: 0, result: 0 })).toMatchObject({ ctr: null, cpc: null, costPerResult: null });

// fatigue
expect(fatigueWindows("2026-12-14")).toEqual({ recent: { since: "2026-12-08", until: "2026-12-14" }, previous: { since: "2026-12-01", until: "2026-12-07" } });
const prev = { impressions: 10000, linkClicks: 200, frequency: 2.5 } as AdPerf;       // CTR 2%
const now = { impressions: 10000, linkClicks: 150, frequency: 3.4 } as AdPerf;        // CTR 1,5% → turun 25%
expect(checkFatigue(now, prev)).toMatchObject({ lelah: true, turun: 0.25 });
expect(checkFatigue({ ...now, frequency: 3 }, prev).lelah).toBe(false);               // tidak > 3
expect(checkFatigue({ ...now, impressions: 999, linkClicks: 10 }, prev).lelah).toBe(false);
expect(checkFatigue(now, undefined)).toMatchObject({ lelah: false, ctrSebelumnya: null, turun: null });

// segments
toSegments("jam", rowsJam09dan10)  // → label "09.00", "10.00", urut jam 0–23
toSegments("usiaGender", [{ keys: { age: "35-44", gender: "female" }, ... }])[0].label === "35-44 · Perempuan"
toSegments("penempatan", ...) // label "Instagram · Reels"; urut spend menurun
toSegments("provinsi", ...)   // label = nilai region apa adanya; urut spend menurun
weekdaySegments([{ date: "2026-12-07", ... }])[0].label === "Senin"   // 7 Des 2026 hari Senin; hasil selalu 7 baris Senin–Minggu

// labels
expect(rankingLabel("ABOVE_AVERAGE")).toBe("Di atas rata-rata");
expect(rankingLabel("AVERAGE")).toBe("Rata-rata");
expect(rankingLabel("BELOW_AVERAGE_20")).toBe("Di bawah rata-rata (20% terbawah)");
expect(rankingLabel("UNKNOWN")).toBe("–");
expect(rankingLabel("")).toBe("–");
expect(genderLabel("male")).toBe("Laki-laki");
expect(genderLabel("unknown")).toBe("Tidak diketahui");
expect(placementLabel("facebook", "facebook_reels")).toBe("Facebook · Reels");
expect(placementLabel("instagram", "instagram_stories")).toBe("Instagram · Stories");
expect(ctaLabel("DONATE_NOW")).toBe("Donasi Sekarang");
expect(ctaLabel("LEARN_MORE")).toBe("Selengkapnya");
expect(ctaLabel("SOMETHING_NEW")).toBe("Something New");
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/analysis tests/lib/dates.test.ts`
Expected: FAIL

- [ ] **Step 3: Tulis modulnya**

Semua pembagian pakai `bagi()`. `turun` = (ctrSebelumnya − ctrBaru) ÷ ctrSebelumnya, dibulatkan 4 desimal. Label penempatan:
- buang awalan nama platform dari posisi, misalnya `facebook_reels` → `reels`;
- ganti `_` dengan spasi;
- huruf besar di awal tiap kata.

- [ ] **Step 4: Jalankan tes**

Run: `npx vitest run tests/lib/analysis tests/lib/dates.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/dates.ts src/lib/analysis tests/lib/analysis tests/lib/dates.test.ts
git commit -m "feat(analisis): metrik iklan, kelelahan, segmen, dan label"
```

### Task 4: Orkestrator `loadBahan` dan cache

**Files:**
- Create: `src/lib/analysis/bahan.ts`, `src/lib/analysis/cache.ts`
- Test: `tests/lib/analysis/bahan.test.ts`, `tests/lib/analysis/cache.test.ts`

**Interfaces:**
- Consumes: Task 1–3; `fetchDailyMeta` (`insights.ts`); `loadProgramMonth` (`report/dashboard.ts`); `groupByMonth`, `eachDate`, `yesterdayJakarta` (`dates.ts`); `safeMessage`
- Produces:
  ```ts
  export type Section<T> = { ok: true; data: T } | { ok: false; error: string };
  export type KontenIklan = AdPerf & { creative: AdCreative | null; metrics: AdMetrics; kelelahan: FatigueCheck };
  export type KelelahanItem = { adId: string; adName: string; thumbnailUrl: string; check: FatigueCheck;
    harian: { date: ISODate; ctr: number | null; frequency: number; costPerResult: number | null }[] };
  export type DonasiRingkas = { biaya: number; isiForm: number; transaksi: number; donaturBaru: number; raihanWeb: number };
  export type Bahan = {
    programId: string; since: ISODate; until: ISODate; resultActionType: string; adaKampanye: boolean;
    konten: Section<KontenIklan[]>;            // urut spend menurun
    kelelahan: Section<KelelahanItem[]>;       // 5 iklan dengan spend terbesar di rentang
    audiens: Section<{ usiaGender: Segmen[]; penempatan: Segmen[]; provinsi: Segmen[] }>;
    waktu: Section<{ jam: Segmen[]; hari: Segmen[] }>;
    riwayat: Section<Activity[]>;
    donasi: Section<DonasiRingkas>;
    catatan: string[];
  };
  export type BahanDeps = { gw: SheetsGateway; fetchImpl?: typeof fetch };
  export function loadBahan(input: { program: Program; campaignIds: string[]; since: ISODate; until: ISODate }, deps: BahanDeps): Promise<Bahan>;
  export function monthRange(month: ISODate, yesterday: ISODate): { since: ISODate; until: ISODate } | null;
  export const CATATAN_DONASI = "Donasi dari Metabase hanya tersedia per program, tidak bisa dipecah per iklan. Per iklan hanya ada result dari pixel Meta.";
  // cache.ts
  export function memo<T>(key: string, ttlMs: number, fn: () => Promise<T>, keep: (v: T) => boolean): Promise<T>;
  export function clearMemoForTests(): void;
  export const BAHAN_TTL_MS = 10 * 60 * 1000;
  export function loadBahanCached(...args: Parameters<typeof loadBahan>): Promise<Bahan>; // key `${program.id}|${since}|${until}`, simpan hanya bila semua bagian ok
  ```

- [ ] **Step 1: Tulis tes yang gagal**

Pakai `vi.mock` untuk modul `ads`, `breakdowns`, `insights`, dan `report/dashboard`, supaya tes ini tidak bergantung pada bentuk URL.

```ts
it("tanpa kampanye: adaKampanye false, bagian Meta ok dengan isi kosong, tidak memanggil Meta", async () => {
  const b = await loadBahan({ program, campaignIds: [], since: "2026-12-01", until: "2026-12-07" }, { gw });
  expect(b.adaKampanye).toBe(false);
  expect(b.konten).toEqual({ ok: true, data: [] });
  expect(fetchAdPerf).not.toHaveBeenCalled();
  expect(fetchBreakdown).not.toHaveBeenCalled();
  expect(b.catatan).toContain(CATATAN_DONASI);
});
it("breakdown provinsi gagal: audiens error tersaring, bagian lain tetap ok", async () => {
  vi.mocked(fetchBreakdown).mockImplementation(async (_a, kind) => {
    if (kind === "provinsi") throw new Error("Meta API: izin ditolak https://graph.facebook.com/x?access_token=EAAB" + "x".repeat(30));
    return [];
  });
  const b = await loadBahan(input, { gw });
  expect(b.audiens.ok).toBe(false);
  expect((b.audiens as { error: string }).error).not.toContain("access_token");
  expect(b.konten.ok).toBe(true);
  expect(b.waktu.ok).toBe(true);
});
it("konten urut spend menurun, digabung creative dan tanda kelelahan dari dua jendela 7 hari", async () => {
  // fetchAdPerf dipanggil 3× (rentang, jendela baru, jendela sebelumnya) dengan since/until dari fatigueWindows(until)
  ...
  expect(b.konten.data.map((k) => k.adId)).toEqual(["A1", "A2"]);
  expect(b.konten.data[0].kelelahan.lelah).toBe(true);
});
it("kelelahan memuat maksimal 5 iklan spend terbesar dan meminta harian hanya untuk id itu", async () => { ... });
it("donasi menjumlahkan hari dalam rentang dari tab bulan, termasuk rentang lintas dua bulan", async () => {
  // loadProgramMonth palsu untuk Nov dan Des; rentang 2026-11-29..2026-12-02 → hanya 4 hari itu dijumlah
});
it("monthRange", () => {
  expect(monthRange("2026-12-01", "2026-12-10")).toEqual({ since: "2026-12-01", until: "2026-12-10" });
  expect(monthRange("2026-11-01", "2026-12-10")).toEqual({ since: "2026-11-01", until: "2026-11-30" });
  expect(monthRange("2027-01-01", "2026-12-10")).toBeNull();
});
// cache.test.ts
it("memo memakai hasil yang sama dalam TTL dan memanggil ulang setelah TTL (vi.useFakeTimers)", ...);
it("memo tidak menyimpan hasil bila keep() false", ...);
it("memo tidak menyimpan galat", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/lib/analysis/bahan.test.ts tests/lib/analysis/cache.test.ts`
Expected: FAIL

- [ ] **Step 3: Tulis `bahan.ts` dan `cache.ts`**

- Tiap bagian dibungkus `section(async () => ...)` yang menangkap galat menjadi `{ ok:false, error: safeMessage(e) }`. Semua bagian berjalan paralel.
- `waktu.hari` diambil dari `fetchDailyMeta` lewat `weekdaySegments`.
- Biaya per result di `harian` dihitung dari `AdDaily`.

- [ ] **Step 4: Jalankan semua tes**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/analysis tests/lib/analysis
git commit -m "feat(analisis): orkestrator bahan analisis per program dengan cache"
```

### Task 5: API agen (token, program, bahan)

**Files:**
- Create: `src/lib/bearer.ts` (pindahkan `bearerOk` dari route harian dan pakai di sana juga)
- Create: `src/lib/agen/auth.ts`
- Create: `src/app/api/agen/program/route.ts`, `src/app/api/agen/bahan/route.ts`
- Modify: `src/lib/env.ts` (tambah `AGENT_TOKEN` opsional), `src/middleware.ts` (kecualikan `api/agen`), `.env.example`, `docs/coolify.md` (baris env `AGENT_TOKEN`)
- Test: `tests/api/agen.test.ts`, kasus baru di `tests/lib/env.test.ts`, `tests/auth.config.test.ts` atau tes matcher middleware bila sudah ada polanya

**Interfaces:**
- Consumes: `loadBahanCached`, `monthRange` tidak dipakai di sini; `createSheetsContext`; `repo.listPrograms`, `repo.listKampanye`; `errorResponse` (`lib/pull/errors.ts`)
- Produces:
  - `bearerOk(header: string | null, secret: string): boolean`
  - `agentGuard(request: Request): Response | null`. Mengembalikan 503 atau 401 sebagai `Response`, atau `null` bila boleh lanjut.
  - `GET /api/agen/program` → `{ program: { id, nama, aktif, metaResultActionType, kampanye: { id: string, nama: string }[] }[] }`. Tanpa `spreadsheetId` dan tanpa kunci apa pun.
  - `GET /api/agen/bahan?program=<id>&dari=<YYYY-MM-DD>&sampai=<YYYY-MM-DD>` → `Bahan` (Task 4)

- [ ] **Step 1: Tulis tes yang gagal di `tests/api/agen.test.ts`**

Ikuti pola `tests/api/jobs.test.ts`. Mock `createSheetsContext` dan `loadBahanCached`.

```ts
it("503 bila AGENT_TOKEN tidak diisi, untuk kedua endpoint", ...);
it("401 tanpa header, token salah, dan token panjang sama tapi beda; loadBahanCached tidak dipanggil", ...);
it("program: 200 berisi program dan kampanyenya, tanpa spreadsheetId", async () => {
  const body = await (await GETprogram(req("/api/agen/program", TOKEN))).json();
  expect(body.program[0]).toEqual({ id: "A", nama: "Program A", aktif: true, metaResultActionType: "purchase", kampanye: [{ id: "111", nama: "Kampanye 1" }] });
  expect(JSON.stringify(body)).not.toContain("spreadsheet");
});
it("bahan: default 30 hari berakhir kemarin WIB", async () => {
  vi.setSystemTime(new Date("2026-12-11T03:00:00Z")); // kemarin WIB = 2026-12-10
  await GETbahan(req("/api/agen/bahan?program=A", TOKEN));
  expect(vi.mocked(loadBahanCached).mock.calls[0][0]).toMatchObject({ since: "2026-11-11", until: "2026-12-10", campaignIds: ["111"] });
});
it.each([
  ["dari=2026-12-05&sampai=2026-12-01", 400],
  ["dari=2026-08-01&sampai=2026-12-01", 400],   // > 93 hari
  ["dari=2026-12-01&sampai=2026-12-11", 400],   // setelah kemarin
  ["dari=1-12-2026&sampai=2026-12-05", 400],
])("bahan: rentang %s → %i", ...);
it("bahan: program tidak dikenal → 404 {error:'Program tidak ditemukan'}", ...);
it("bahan: Google belum tersambung → 409 lewat errorResponse", ...);
// env.test.ts
it("AGENT_TOKEN opsional; bila diisi < 32 karakter ditolak", ...);
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/api/agen.test.ts tests/lib/env.test.ts`
Expected: FAIL

- [ ] **Step 3: Implementasi**

- `AGENT_TOKEN: z.string().min(32).optional()`.
- Matcher middleware: tambahkan `api/agen` ke daftar pengecualian, berdampingan dengan `api/jobs`.
- Route memakai `export const runtime = "nodejs"` dan `export const dynamic = "force-dynamic"`.
- Validasi query dengan zod. Pesan 400 dalam bahasa Indonesia, misalnya "Rentang maksimal 93 hari" atau "Tanggal sampai tidak boleh setelah kemarin".
- Pastikan `deploy/` (Caddyfile versi Compose) tidak memblokir `/api/agen/*`. Yang diblokir hanya `/api/jobs/*`.
- Tambah `AGENT_TOKEN` di `.env.example` dan di tabel env `docs/coolify.md` dengan isi "hasil `openssl rand -hex 32`; kosongkan untuk mematikan API agen".

- [ ] **Step 4: Jalankan semua tes**

Run: `npm test`
Expected: PASS. `tests/api/jobs.test.ts` tetap lulus setelah `bearerOk` dipindah.

- [ ] **Step 5: Commit**

```bash
git add src/lib/bearer.ts src/lib/agen src/app/api/agen src/app/api/jobs src/lib/env.ts src/middleware.ts .env.example docs/coolify.md tests
git commit -m "feat(api): API agen dengan token untuk daftar program dan bahan analisis"
```

### Task 6: Bagian bahan analisis di halaman Data iklan

**Files:**
- Create: `src/components/bahan/BahanAnalisis.tsx` (server component async)
- Create: `src/components/bahan/KontenIklan.tsx` (client: urutkan per metrik)
- Create: `src/components/bahan/Kelelahan.tsx`, `src/components/bahan/Sparkline.tsx` (client, recharts)
- Create: `src/components/bahan/Audiens.tsx`, `src/components/bahan/Waktu.tsx`, `src/components/bahan/Riwayat.tsx`, `src/components/bahan/SectionError.tsx`
- Create: `src/lib/analysis/sort.ts`
- Modify: `src/app/(admin)/iklan/page.tsx`, `next.config.ts` (izinkan gambar mini dari Meta bila memakai `next/image`; boleh juga `<img>` biasa dengan `loading="lazy"`)
- Test: `tests/lib/analysis/sort.test.ts`

**Interfaces:**
- Consumes: `loadBahanCached`, `monthRange`, `Bahan` dan tipe-tipe bagiannya (Task 4), label (Task 3), `card`, `CardHeader`, `th`, `td` (`components/ui.tsx`), `angka`, `rupiah`, `rupiahAtauStrip`, `persen` (`format.ts`)
- Produces:
  - `sortKonten(items: KontenIklan[], key: SortKey, dir: "asc" | "desc"): KontenIklan[]`
  - `SortKey = "spend" | "result" | "costPerResult" | "ctr" | "cpc" | "frequency" | "hookRate" | "holdRate"`
  - Nilai `null` selalu diletakkan di akhir, apa pun arah urutannya.

- [ ] **Step 1: Tulis tes `sort.test.ts` yang gagal**

```ts
expect(sortKonten([a(null), a(3), a(1)], "costPerResult", "asc").map(cpr)).toEqual([1, 3, null]);
expect(sortKonten([a(null), a(3), a(1)], "costPerResult", "desc").map(cpr)).toEqual([3, 1, null]);
expect(sortKonten(items, "spend", "desc")[0].adId).toBe("A1");
```

- [ ] **Step 2: Jalankan dan pastikan gagal, lalu tulis `sort.ts` dan jalankan sampai lulus**

Run: `npx vitest run tests/lib/analysis/sort.test.ts`
Expected: FAIL, lalu PASS

- [ ] **Step 3: Tulis komponen dan pasang di halaman**

Di `page.tsx`, setelah tabel Data harian:
```tsx
<Suspense fallback={<BahanSkeleton />}>
  <BahanAnalisis program={program} since={range.since} until={range.until} />
</Suspense>
```
- `range` = `monthRange(month.month, yesterdayJakarta())`. Bila `null`, bagian ini tidak dirender.
- `BahanAnalisis` mengambil `campaignIds` dari `repo.listKampanye(program.id)` dan memanggil `loadBahanCached`.
- Urutan kartu: Konten iklan → Kelelahan kreatif → Audiens → Waktu → Riwayat perubahan → catatan donasi.
- Isi tiap kartu:
  - **Konten iklan:**
    - baris berisi gambar mini 56px, nama iklan, ad set · kampanye, teks utama terpotong 2 baris (lengkap di `title`), judul, dan CTA (`ctaLabel`);
    - kolom metrik: spend, jangkauan, frekuensi (1 desimal), klik, CTR, CPC, result, biaya/result, hook, hold, dan tiga peringkat (`rankingLabel`);
    - lencana "Mulai lelah" bila `kelelahan.lelah`;
    - tombol judul kolom untuk mengurutkan;
    - tabel bisa digeser horizontal di layar kecil.
  - **Kelelahan:** satu baris per iklan berisi frekuensi 7 hari, CTR 7 hari baru vs sebelumnya, persen turun, dan dua sparkline (CTR dan frekuensi harian). Keterangan ambang ditulis di sub-judul kartu: "Ditandai bila frekuensi 7 hari > 3, tayangan ≥ 1.000, dan CTR turun ≥ 20%".
  - **Audiens:** tiga tabel (Usia & jenis kelamin, Penempatan, Provinsi) dengan kolom spend, result, biaya/result, dan CTR. Kolom spend punya batang tipis proporsional berwarna aksen, dengan angka tetap ditulis.
  - **Waktu:** grafik batang result per jam (0–23) memakai recharts dengan tooltip, ditambah tabel 7 hari (Senin–Minggu).
  - **Riwayat perubahan:** daftar kronologis terbaru di atas. Waktu ditampilkan dalam WIB dengan format "3 Des 2026 09.15". Sub-judul "Seluruh akun iklan (100 kejadian terbaru)".
  - **Catatan:** `bahan.catatan`, ditambah ringkasan donasi dari `bahan.donasi`.
- Bagian yang `ok:false` menampilkan `SectionError` dengan pesan error, tanpa menjatuhkan kartu lain.
- Bila `adaKampanye` false, satu kartu: "Belum ada kampanye untuk program ini. Tambahkan di Pengaturan." dengan tautan.

Pakai gaya yang sudah ada: `card`, `CardHeader`, `th`, `td`, dan warna token Tailwind proyek. Grafik mengikuti skill dataviz:
- satu seri;
- tanpa legend;
- grid samar;
- tooltip saat hover.

- [ ] **Step 4: Verifikasi**

Run: `npm test && npm run lint && npm run build`
Expected: semua lulus, build sukses tanpa galat tipe.

Lalu jalankan `npm run dev` dengan env tiruan (`.env.example`), buka `/iklan` setelah login tiruan atau dengan `BahanAnalisis` dirender dari data palsu di halaman uji sementara, dan ambil tangkapan layar lewat Playwright. Periksa:
- tidak ada teks bertabrakan;
- tabel bisa digeser di lebar 390px;
- "–" muncul untuk hook/hold iklan gambar.

Hapus halaman uji sementara sebelum commit.

- [ ] **Step 5: Commit**

```bash
git add src/components/bahan src/lib/analysis/sort.ts tests/lib/analysis/sort.test.ts "src/app/(admin)/iklan/page.tsx" next.config.ts
git commit -m "feat(iklan): bahan analisis lengkap di halaman Data iklan"
```
