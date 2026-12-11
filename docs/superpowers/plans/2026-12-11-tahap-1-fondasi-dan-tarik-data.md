# Tahap 1: Fondasi + Tarik Data Otomatis — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi web Difund yang bisa login (khusus pemilik), mengatur pemetaan program ↔ kampanye Meta ↔ question Metabase ↔ spreadsheet, dan setiap pukul 06.00 WIB (atau manual) mengisi spreadsheet laporan harian program dari Meta Ads dan Metabase.

**Architecture:** Next.js (App Router, TypeScript) satu aplikasi. Semua data disimpan di Google Sheets lewat satu lapisan `SheetsGateway`, supaya logika bisa dites dengan gateway palsu. Klien Meta dan Metabase adalah fungsi `fetch` murni. Orkestrator `runPull` menggabungkan keduanya, menulis ke tab bulan, dan mencatat log. Penjadwal adalah container cron terpisah yang memanggil endpoint internal.

**Tech Stack:** Node 22, Next.js 15 + React 19, TypeScript strict, Tailwind CSS, Auth.js v5 (`next-auth@beta`) dengan Google provider, `googleapis`, `zod`, Vitest. Docker Compose + Caddy di VPS.

**Spec:** `docs/superpowers/specs/2026-12-11-difund-dashboard-design.md` (bagian 3, 6.1, 6.7, 6.8). Rencana ini mencakup langkah 1–2 dari bagian 6.9. Langkah 3–6 punya rencana sendiri.

## Global Constraints

- Semua teks antarmuka berbahasa Indonesia.
- Zona waktu bisnis: `Asia/Jakarta`. "Kemarin" dihitung dalam WIB.
- Nama tab bulan: `"<NamaBulan> <Tahun>"` dengan nama bulan Indonesia: Januari, Februari, Maret, April, Mei, Juni, Juli, Agustus, September, Oktober, November, Desember (contoh `"Desember 2026"`).
- Tata letak tab bulan: baris 1 judul, baris 2 keterangan, baris tanggal `d` ada di baris `d + 2`, baris TOTAL di baris `jumlahHari + 3`.
- Aplikasi hanya menulis kolom sumber **B–H dan O–Q** di baris tanggal. Kolom I–N tidak pernah ditulis. Satu-satunya sel di baris TOTAL yang ditulis adalah **B (Jangkauan bulanan dari Meta)**.
- Pemetaan kolom: B=reach, C=impressions, D=inline_link_clicks, E=isi_form, F=result (jumlah action bertipe `metaResultActionType`), G=transaksi, H=donatur_baru, O=nilai action bertipe `metaResultActionType`, P=raihan_donasi, Q=spend.
- Tanggal tanpa data ditulis `0`, bukan dikosongkan.
- Tidak boleh ada data pribadi donatur. Question Metabase hanya mengembalikan agregat per tanggal.
- Token/kunci hanya lewat environment variable. Tidak pernah di-commit, ditulis ke Sheets, atau dicetak di log.
- Iklan: tahap ini **hanya membaca** dari Meta. Tidak ada panggilan yang mengubah kampanye.

## Review Focus

1. **Rentang manual melintasi dua bulan** (misalnya 28 Nov–3 Des): baris harus tertulis di dua tab, dan tab yang belum ada dibuat. → tes di Task 6 dan Task 7.
2. **Bulan dengan jumlah hari berbeda dari tab sumber** (tab baru 31 hari diduplikasi dari tab 30 hari, atau Februari): baris TOTAL harus berada di `jumlahHari + 3`, dengan baris tanggal yang lengkap. → tes di Task 6.
3. **Satu program gagal** (token Meta kedaluwarsa, card Metabase salah): program lain tetap diproses, kegagalan tercatat di Log dan tampil di beranda. → tes di Task 7.
4. **Job terjadwal dijalankan dua kali di hari yang sama**: hasilnya identik, tanpa baris ganda. → tes di Task 6.
5. **Meta tidak mengembalikan baris untuk tanggal tertentu, atau tidak ada action bertipe result**: ditulis 0, bukan error atau `NaN`. → tes di Task 4 dan Task 6.

---

## Struktur file

```
src/
  lib/env.ts                 validasi env (zod)
  lib/dates.ts               tanggal WIB, nama tab, nomor baris
  lib/google/crypto.ts       enkripsi AES-256-GCM token
  lib/google/tokenStore.ts   simpan/ambil refresh token pemilik (file terenkripsi)
  lib/google/client.ts       OAuth2 client siap pakai dari token tersimpan
  lib/sheets/gateway.ts      interface SheetsGateway + implementasi googleapis
  lib/sheets/fakeGateway.ts  gateway in-memory untuk tes
  lib/config/types.ts        Program, Kampanye, LogEntry
  lib/config/repo.ts         baca/tulis tab Program, Kampanye, Log
  lib/meta/insights.ts       klien Meta Insights
  lib/metabase/card.ts       klien Metabase card query
  lib/report/rows.ts         gabung Meta+Metabase → baris harian
  lib/report/monthTab.ts     pastikan tab bulan ada, tulis baris, hitung selisih
  lib/pull/runPull.ts        orkestrator
  auth.ts                    konfigurasi Auth.js
  app/api/auth/[...nextauth]/route.ts
  app/api/jobs/harian/route.ts
  app/api/tarik/route.ts            (POST, eksekusi)
  app/api/tarik/pratinjau/route.ts  (POST, hitung selisih)
  app/(admin)/layout.tsx     layout + sidebar, wajib login
  app/(admin)/page.tsx       beranda
  app/(admin)/pengaturan/... halaman Pengaturan
  app/(admin)/tarik/page.tsx halaman Tarik data
  app/login/page.tsx
tests/                       cermin struktur src/lib
deploy/Dockerfile, deploy/docker-compose.yml, deploy/Caddyfile, deploy/crontab
docs/setup.md                panduan penyiapan pemilik
```

---

### Task 1: Kerangka proyek, env, dan util tanggal

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `tailwind` config, `.env.example`, `.gitignore`, `src/lib/env.ts`, `src/lib/dates.ts`
- Test: `tests/lib/dates.test.ts`, `tests/lib/env.test.ts`

**Interfaces:**
- Produces:
  - `env: Env` dengan field: `OWNER_EMAIL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `TOKEN_ENC_KEY` (64 hex = 32 byte), `TOKEN_STORE_PATH` (default `/data/google-token.enc`), `CONFIG_SPREADSHEET_ID`, `META_ACCESS_TOKEN`, `META_API_VERSION` (default `v23.0`), `METABASE_URL`, `METABASE_API_KEY`, `CRON_SECRET`. `parseEnv(raw: Record<string,string|undefined>): Env` melempar error yang menyebut nama variabel yang hilang.
  - `type ISODate = string` (format `YYYY-MM-DD`)
  - `yesterdayJakarta(now?: Date): ISODate`
  - `eachDate(since: ISODate, until: ISODate): ISODate[]` (inklusif; melempar error kalau since > until atau rentang > 93 hari)
  - `monthTabName(date: ISODate): string`
  - `daysInMonth(date: ISODate): number`
  - `rowForDate(date: ISODate): number` (= hari + 2)
  - `totalRow(date: ISODate): number` (= daysInMonth + 3)
  - `groupByMonth(dates: ISODate[]): Map<string /*tab name*/, ISODate[]>`

- [ ] **Step 1: Scaffold** dengan `npx create-next-app@15 . --ts --tailwind --app --src-dir --eslint --use-npm --no-import-alias`, tambahkan `vitest`, `zod`, `googleapis`, `next-auth@beta`. Tambahkan script `"test": "vitest run"`.

- [ ] **Step 2: Tulis tes yang gagal**

```ts
// tests/lib/dates.test.ts
expect(yesterdayJakarta(new Date('2026-12-11T17:30:00Z'))).toBe('2026-12-11') // 00:30 WIB tgl 12
expect(yesterdayJakarta(new Date('2026-12-11T01:00:00Z'))).toBe('2026-12-10')
expect(eachDate('2026-11-29','2026-12-02')).toEqual(['2026-11-29','2026-11-30','2026-12-01','2026-12-02'])
expect(() => eachDate('2026-12-02','2026-12-01')).toThrow()
expect(monthTabName('2026-12-05')).toBe('Desember 2026')
expect(monthTabName('2027-02-01')).toBe('Februari 2027')
expect(daysInMonth('2028-02-10')).toBe(29)
expect(rowForDate('2026-11-01')).toBe(3)
expect(totalRow('2026-11-15')).toBe(33)   // sesuai sheet contoh November
expect(totalRow('2026-12-15')).toBe(34)
expect([...groupByMonth(['2026-11-30','2026-12-01']).keys()]).toEqual(['November 2026','Desember 2026'])
// tests/lib/env.test.ts
expect(() => parseEnv({})).toThrow(/OWNER_EMAIL/)
expect(() => parseEnv({...valid, TOKEN_ENC_KEY: 'abc'})).toThrow(/TOKEN_ENC_KEY/)
```

- [ ] **Step 3: Jalankan** `npm test` → FAIL (modul belum ada).
- [ ] **Step 4: Implementasikan** `src/lib/dates.ts` tanpa pustaka tanggal: hitung WIB dengan offset tetap +7 jam (Indonesia tanpa DST). Implementasikan `src/lib/env.ts` dengan zod. `env` diekspor lazily (`getEnv()`), supaya tes dan build tidak butuh env lengkap.
- [ ] **Step 5: Jalankan** `npm test` dan `npm run build` → PASS.
- [ ] **Step 6: Commit** `feat: scaffold app with env validation and Jakarta date utils`

---

### Task 2: Login pemilik + penyimpanan token Google

**Files:**
- Create: `src/auth.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/lib/google/crypto.ts`, `src/lib/google/tokenStore.ts`, `src/lib/google/client.ts`, `src/app/login/page.tsx`, `src/middleware.ts`
- Test: `tests/lib/google/crypto.test.ts`, `tests/lib/google/tokenStore.test.ts`, `tests/auth.test.ts`

**Interfaces:**
- Consumes: `getEnv()`
- Produces:
  - `encrypt(plain: string, keyHex: string): string` / `decrypt(blob: string, keyHex: string): string` (format `iv.tag.ciphertext` base64)
  - `saveRefreshToken(token: string): Promise<void>` / `loadRefreshToken(): Promise<string | null>`
  - `isOwner(email: string | null | undefined, ownerEmail: string): boolean` (case-insensitive, trim)
  - `getGoogleAuth(): Promise<OAuth2Client>`, melempar `GoogleNotConnectedError` kalau token belum tersimpan
  - `auth()` dari Auth.js untuk mengecek sesi di server

- [ ] **Step 1: Tulis tes yang gagal**

```ts
expect(decrypt(encrypt('rahasia', KEY), KEY)).toBe('rahasia')
expect(() => decrypt(encrypt('x', KEY), OTHER_KEY)).toThrow()
expect(isOwner(' Pemilik@AmalSholeh.org ', 'pemilik@amalsholeh.org')).toBe(true)
expect(isOwner('orang@lain.org', 'pemilik@amalsholeh.org')).toBe(false)
expect(isOwner(undefined, 'pemilik@amalsholeh.org')).toBe(false)
// tokenStore dengan TOKEN_STORE_PATH di direktori temp:
await saveRefreshToken('rt-1'); expect(await loadRefreshToken()).toBe('rt-1')
// file di disk tidak memuat 'rt-1' dalam bentuk teks biasa
// loadRefreshToken() pada file yang belum ada → null
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan.** Google provider dengan `authorization.params`: `access_type: "offline"`, `prompt: "consent"`, scope `openid email profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive`. Callback `signIn` menolak kalau `!isOwner(...)`. Callback `jwt` memanggil `saveRefreshToken(account.refresh_token)` kalau refresh token ada. Sesi memakai strategi JWT. `middleware.ts` mengarahkan semua rute kecuali `/login`, `/api/auth/*`, `/api/jobs/*`, dan `/minta/*` (dipakai tahap 3) ke `/login` kalau belum login. Tulis file token dengan mode `0600`.
- [ ] **Step 4: Jalankan** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: owner-only Google login with encrypted refresh token store`

---

### Task 3: SheetsGateway + repositori konfigurasi

**Files:**
- Create: `src/lib/sheets/gateway.ts`, `src/lib/sheets/fakeGateway.ts`, `src/lib/config/types.ts`, `src/lib/config/repo.ts`
- Test: `tests/lib/config/repo.test.ts`, `tests/lib/sheets/fakeGateway.test.ts`

**Interfaces:**
- Consumes: `getGoogleAuth()`
- Produces:

```ts
interface SheetsGateway {
  listTabs(spreadsheetId: string): Promise<{ title: string; sheetId: number }[]>
  read(spreadsheetId: string, rangeA1: string): Promise<(string | number)[][]>
  writeRanges(spreadsheetId: string, data: { range: string; values: (string | number)[][] }[]): Promise<void>
  appendRows(spreadsheetId: string, tab: string, rows: (string | number)[][]): Promise<void>
  duplicateTab(spreadsheetId: string, sourceSheetId: number, newTitle: string): Promise<number /*new sheetId*/>
  insertRowsCopyingAbove(spreadsheetId: string, sheetId: number, beforeRow1Based: number, count: number): Promise<void>
  deleteRows(spreadsheetId: string, sheetId: number, startRow1Based: number, count: number): Promise<void>
}
createGoogleSheetsGateway(): Promise<SheetsGateway>
class FakeSheetsGateway implements SheetsGateway  // sel disimpan di Map per tab; mendukung A1 seperti 'Tab!B3:H3'

type Program = { id: string; nama: string; spreadsheetId: string; metaAdAccountId: string /* tanpa 'act_' */;
  metaResultActionType: string; metabaseCardIds: number[] /* ≥1; >1 = satu question per kampanye, hasil dijumlahkan */; metabaseProgramParam: string /* boleh '' */; aktif: boolean }
type Kampanye = { programId: string; metaCampaignId: string; nama: string }
type LogEntry = { waktu: string /*ISO*/; jenis: 'terjadwal' | 'manual'; programId: string; tanggalMulai: ISODate;
  tanggalSelesai: ISODate; status: 'berhasil' | 'gagal' | 'dilewati'; pesan: string }

class ConfigRepo { constructor(gw: SheetsGateway, configSpreadsheetId: string)
  listPrograms(): Promise<Program[]>; upsertProgram(p: Program): Promise<void>
  listKampanye(programId?: string): Promise<Kampanye[]>; setKampanye(programId: string, items: Kampanye[]): Promise<void>
  appendLog(entries: LogEntry[]): Promise<void>; recentLogs(limit: number): Promise<LogEntry[]> }
```

- Tab dan kolom spreadsheet konfigurasi (baris 1 = header, persis):
  - `Program`: `id | nama | spreadsheet_id | meta_ad_account_id | meta_result_action_type | metabase_card_ids | metabase_program_param | aktif` (`metabase_card_ids` dipisah koma, misalnya `56` atau `701,702`)
  - `Kampanye`: `program_id | meta_campaign_id | nama`
  - `Log`: `waktu | jenis | program_id | tanggal_mulai | tanggal_selesai | status | pesan`
  - `ConfigRepo.ensureTabs()` membuat tab dan header yang belum ada (dipanggil saat Pengaturan pertama kali dibuka).

- [ ] **Step 1: Tulis tes yang gagal** dengan `FakeSheetsGateway`:

```ts
await repo.ensureTabs()
await repo.upsertProgram(sudan)            // sisip
await repo.upsertProgram({...sudan, nama:'Sudan 2'}) // perbarui baris yang sama, tidak menambah
expect(await repo.listPrograms()).toEqual([{...sudan, nama:'Sudan 2'}])
await repo.setKampanye('sudan', [k1, k2]); await repo.setKampanye('sudan', [k2])
expect(await repo.listKampanye('sudan')).toEqual([k2])  // diganti, bukan ditambah
// baris dengan aktif 'FALSE'/'false'/'' → aktif=false; metabase_card_ids '56, 57' → [56,57]; ada bagian bukan angka atau kosong → baris dilewati + tidak melempar
await repo.appendLog([log1, log2]); expect(await repo.recentLogs(1)).toEqual([log2]) // terbaru dulu
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan.** Gateway asli memakai `google.sheets({version:'v4', auth})`. Penulisan memakai `values.batchUpdate` dengan `valueInputOption: 'RAW'`. Operasi baris memakai `spreadsheets.batchUpdate` (`duplicateSheet`, `insertDimension` + `copyPaste` dari baris di atasnya dengan `PASTE_NORMAL`, `deleteDimension`).
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: sheets gateway and config repository`

---

### Task 4: Klien Meta Insights

**Files:**
- Create: `src/lib/meta/insights.ts`
- Test: `tests/lib/meta/insights.test.ts`, `tests/fixtures/meta-insights.json`

**Interfaces:**
- Consumes: `getEnv()` (`META_ACCESS_TOKEN`, `META_API_VERSION`)
- Produces:

```ts
type DailyMeta = { date: ISODate; reach: number; impressions: number; linkClicks: number; result: number; resultValue: number; spend: number }
fetchDailyMeta(args: { adAccountId: string; campaignIds: string[]; resultActionType: string; since: ISODate; until: ISODate }, fetchImpl?: typeof fetch): Promise<DailyMeta[]>
fetchReach(args: { adAccountId: string; campaignIds: string[]; since: ISODate; until: ISODate }, fetchImpl?: typeof fetch): Promise<number>
fetchActiveCampaignIds(args: { adAccountId: string; campaignIds: string[]; date: ISODate }, fetchImpl?: typeof fetch): Promise<string[]>
class MetaApiError extends Error { code?: number }
```

- Request `fetchDailyMeta`: `GET https://graph.facebook.com/{ver}/act_{adAccountId}/insights` dengan `level=account`, `time_increment=1`, `time_range={"since","until"}`, `filtering=[{"field":"campaign.id","operator":"IN","value":[...]}]`, `fields=reach,impressions,inline_link_clicks,spend,actions,action_values`, `limit=100`. Ikuti `paging.next` sampai habis. Token dikirim di header `Authorization: Bearer`.
- `fetchReach`: query yang sama tanpa `time_increment` (seluruh rentang = 1 baris). Hasilnya `reach`, atau 0 kalau tidak ada baris.
- `fetchActiveCampaignIds`: kampanye yang `effective_status` ACTIVE (`GET /act_{id}/campaigns?filtering=[id IN ...]&fields=id,effective_status`) **digabung** dengan kampanye yang `spend > 0` pada `date` (insights `level=campaign`).
- `campaignIds` kosong → kembalikan `[]` / `0` tanpa memanggil API.

- [ ] **Step 1: Tulis tes yang gagal** dengan `fetchImpl` palsu:

```ts
// fixture: 2 halaman (paging.next), tanggal 2026-12-01 berisi actions [{action_type:'purchase',value:'3'}], action_values [{action_type:'purchase',value:'450000'}], spend '125000.50'
expect(rows[0]).toEqual({ date:'2026-12-01', reach:1200, impressions:3400, linkClicks:85, result:3, resultValue:450000, spend:125000.5 })
// baris tanpa actions → result 0, resultValue 0 (bukan NaN)
// fetch dipanggil 2x (ikut paging); URL berisi time_increment=1 dan filter campaign.id IN
// respons {error:{message,code:190}} → reject MetaApiError dengan code 190, pesan TIDAK memuat token
expect(await fetchDailyMeta({...args, campaignIds: []}, spy)).toEqual([]); expect(spy).not.toHaveBeenCalled()
// fetchActiveCampaignIds: ACTIVE ['1'] + spend>0 ['2'] → ['1','2'] tanpa duplikat
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan.** Semua angka diparse dengan `Number()`, nilai tidak valid jadi 0.
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: Meta insights client`

---

### Task 5: Klien Metabase

**Files:**
- Create: `src/lib/metabase/card.ts`
- Test: `tests/lib/metabase/card.test.ts`

**Interfaces:**
- Consumes: `getEnv()` (`METABASE_URL`, `METABASE_API_KEY`)
- Produces:

```ts
type DailyWeb = { date: ISODate; isiForm: number; transaksi: number; donaturBaru: number; raihanDonasi: number }
fetchDailyWeb(args: { cardId: number; programParam: string; since: ISODate; until: ISODate }, fetchImpl?: typeof fetch): Promise<DailyWeb[]>
class MetabaseError extends Error {}
```

- **Kontrak question** (ditulis juga di `docs/setup.md`): question native SQL dengan template tag `tanggal_mulai` (Date), `tanggal_selesai` (Date), dan opsional `program` (Text). Kolom hasil persis: `tanggal`, `isi_form`, `transaksi`, `donatur_baru`, `raihan_donasi`. Satu baris per tanggal.
- Request: `POST {METABASE_URL}/api/card/{cardId}/query/json`, header `x-api-key`, body form-urlencoded `parameters=<JSON>` berisi `{type:'date/single', target:['variable',['template-tag','tanggal_mulai']], value: since}`, sama untuk `tanggal_selesai`, ditambah `program` (`type:'category'`) kalau `programParam` tidak kosong.

- [ ] **Step 1: Tulis tes yang gagal:**

```ts
// respons [{tanggal:'2026-12-01T00:00:00+07:00', isi_form:10, transaksi:4, donatur_baru:2, raihan_donasi:'500000'}]
expect(rows).toEqual([{ date:'2026-12-01', isiForm:10, transaksi:4, donaturBaru:2, raihanDonasi:500000 }])
// programParam '' → parameters tidak memuat template-tag 'program'
// respons tanpa kolom 'donatur_baru' → reject MetabaseError yang menyebut 'donatur_baru'
// HTTP 401 → reject MetabaseError 'API key Metabase ditolak'
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan.** Normalisasi `tanggal` ke `YYYY-MM-DD` (ambil 10 karakter pertama).
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: Metabase card client`

---

### Task 6: Baris harian + penulis tab bulan

**Files:**
- Create: `src/lib/report/rows.ts`, `src/lib/report/monthTab.ts`
- Test: `tests/lib/report/rows.test.ts`, `tests/lib/report/monthTab.test.ts`

**Interfaces:**
- Consumes: `DailyMeta`, `DailyWeb`, `SheetsGateway`, util tanggal
- Produces:

```ts
type DailyRow = { date: ISODate; B: number; C: number; D: number; E: number; F: number; G: number; H: number; O: number; P: number; Q: number }
buildRows(dates: ISODate[], meta: DailyMeta[], web: DailyWeb[]): DailyRow[]   // tanggal tanpa data → semua 0
ensureMonthTab(gw: SheetsGateway, spreadsheetId: string, anyDateInMonth: ISODate): Promise<void>
diffCount(gw: SheetsGateway, spreadsheetId: string, rows: DailyRow[]): Promise<number>  // sel B–H,O–Q yang nilainya akan berubah; sel kosong dianggap 0
writeRows(gw: SheetsGateway, spreadsheetId: string, rows: DailyRow[], monthlyReach?: Map<string /*tab*/, number>): Promise<void>
```

- `ensureMonthTab`: kalau tab `monthTabName` sudah ada, tidak melakukan apa-apa. Kalau belum, pilih tab sumber, yaitu tab bulan terbaru yang namanya bisa diparse (tab lain diabaikan), lalu duplikasi. Sesuaikan jumlah baris tanggal: baris tanggal sumber = `totalRow(sumber) - 3`. Kalau kurang, `insertRowsCopyingAbove` sebelum baris TOTAL. Kalau lebih, `deleteRows` tepat di atas baris TOTAL. Setelah itu tulis kolom A baris tanggal = 1..n, dan kosongkan (tulis 0) B–H, O–Q baris tanggal serta B baris TOTAL. Kalau tidak ada tab bulan sama sekali, lempar error "Spreadsheet program belum punya tab bulan sebagai contoh".
- `writeRows`: kelompokkan per bulan, panggil `ensureMonthTab`, lalu satu `writeRanges` per spreadsheet dengan dua range per baris (`'Tab'!B{r}:H{r}`, `'Tab'!O{r}:Q{r}`) dan `'Tab'!B{total}` dari `monthlyReach`. Nama tab di A1 dikutip dengan petik tunggal.

- [ ] **Step 1: Tulis tes yang gagal** dengan `FakeSheetsGateway` yang diisi tab "November 2026" (30 hari, TOTAL di baris 33, kolom I berisi rumus string `=IFERROR(D3/C3,"")`):

```ts
expect(buildRows(['2026-12-01','2026-12-02'], [metaDec1], [])[1]).toEqual({ date:'2026-12-02', B:0,C:0,D:0,E:0,F:0,G:0,H:0,O:0,P:0,Q:0 })
await ensureMonthTab(gw, SID, '2026-12-10')
// tab 'Desember 2026' ada; A3..A33 = 1..31; A34 = 'TOTAL'; I33 berisi rumus yang disalin dari baris di atasnya
await ensureMonthTab(gw, SID, '2027-02-10') // sumber terbaru = Desember (31) → Februari 28 hari, TOTAL di baris 31
await writeRows(gw, SID, rowsNov29toDec2, new Map([['Desember 2026', 9999]]))
// 'November 2026'!B31 (tgl 29) dan 'Desember 2026'!B3 (tgl 1) terisi; 'Desember 2026'!B34 = 9999
// kolom I–N tidak berubah di semua baris
await writeRows(...sama lagi...) // state gateway identik dengan setelah tulis pertama (idempoten)
expect(await diffCount(gw, SID, rowsNov29toDec2)).toBe(0)
expect(await diffCount(gw, SID, [{...row, B: row.B + 1}])).toBe(1)
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan.**
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: daily row builder and month tab writer`

---

### Task 7: Orkestrator tarik data

**Files:**
- Create: `src/lib/pull/runPull.ts`
- Test: `tests/lib/pull/runPull.test.ts`

**Interfaces:**
- Consumes: `ConfigRepo`, `fetchDailyMeta`, `fetchReach`, `fetchActiveCampaignIds`, `fetchDailyWeb`, `buildRows`, `writeRows`, `diffCount`
- Produces:

```ts
type PullDeps = { repo: ConfigRepo; gw: SheetsGateway; meta: { fetchDailyMeta; fetchReach; fetchActiveCampaignIds }; web: { fetchDailyWeb }; now: () => Date }
type PullRequest = { mode: 'terjadwal' } | { mode: 'manual'; programIds: string[]; since: ISODate; until: ISODate }
type ProgramResult = { programId: string; status: 'berhasil' | 'gagal' | 'dilewati'; pesan: string; rowsWritten: number }
runPull(req: PullRequest, deps: PullDeps): Promise<ProgramResult[]>
previewPull(req: Extract<PullRequest,{mode:'manual'}>, deps: PullDeps): Promise<{ programId: string; changedCells: number }[]>
```

- Mode terjadwal: tanggal = `yesterdayJakarta(now())`. Untuk tiap program `aktif`: ambil kampanyenya, lalu `fetchActiveCampaignIds`. Kalau hasilnya kosong → `dilewati` ("Tidak ada kampanye aktif"). Kalau ada, data Meta diambil untuk **semua kampanye yang dipetakan** ke program (bukan hanya yang aktif), supaya angka gabungannya benar.
- Kedua mode: `monthlyReach` dihitung untuk setiap bulan yang tersentuh dengan `fetchReach` dari tanggal 1 sampai `min(akhir bulan, kemarin)`.
- Data website: `fetchDailyWeb` dipanggil untuk setiap `metabaseCardIds`, lalu kolom angka dijumlahkan per tanggal sebelum `buildRows`.
- Error per program ditangkap. Status `gagal` dengan `pesan = error.message` (tanpa stack, tanpa token). Program berikutnya tetap jalan.
- Setiap `ProgramResult` ditulis ke Log lewat satu `appendLog`.

- [ ] **Step 1: Tulis tes yang gagal** dengan dependensi palsu:

```ts
// 2 program aktif + 1 nonaktif; program A punya kampanye aktif, program B tidak
const res = await runPull({ mode:'terjadwal' }, deps({ now: '2026-12-11T00:00:00Z' }))  // 07.00 WIB → kemarin 2026-12-10
expect(res.map(r=>[r.programId,r.status])).toEqual([['A','berhasil'],['B','dilewati']])
// fetchDailyMeta untuk A dipanggil dengan campaignIds = SEMUA kampanye A, since=until='2026-12-10'
// fetchReach dipanggil dengan since '2026-12-01' until '2026-12-10'
// meta.fetchDailyMeta untuk A melempar MetaApiError('Token kedaluwarsa') → A 'gagal', B tetap diproses, Log berisi 2 entri
// manual { programIds:['A'], since:'2026-11-29', until:'2026-12-02' } → writeRows menerima 4 baris; fetchReach dipanggil utk Nov (01–30) dan Des (01–02)
// program dengan metabaseCardIds [701,702]: fetchDailyWeb dipanggil 2x, isiForm per tanggal = jumlah keduanya
// previewPull mengembalikan changedCells dari diffCount tanpa memanggil writeRows
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan.**
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: pull orchestrator with per-program isolation and logging`

---

### Task 8: Endpoint API

**Files:**
- Create: `src/app/api/jobs/harian/route.ts`, `src/app/api/tarik/route.ts`, `src/app/api/tarik/pratinjau/route.ts`, `src/lib/pull/deps.ts` (merakit `PullDeps` asli)
- Test: `tests/api/jobs.test.ts`, `tests/api/tarik.test.ts`

**Interfaces:**
- Consumes: `runPull`, `previewPull`, `auth()`, `getEnv()`
- Produces:
  - `POST /api/jobs/harian`: header `Authorization: Bearer {CRON_SECRET}` → `200 {results: ProgramResult[]}`. Secret salah atau tidak ada → `401`. Perbandingan secret memakai `timingSafeEqual`.
  - `POST /api/tarik/pratinjau`: wajib sesi pemilik. Body `{programIds, since, until}` divalidasi zod (format tanggal, since ≤ until, ≤ 93 hari) → `200 {preview}`.
  - `POST /api/tarik`: wajib sesi pemilik. Body sama → `200 {results}`. Tanpa sesi → `401`. Body tidak valid → `400 {error}` dalam bahasa Indonesia.
  - `GoogleNotConnectedError` → `409 {error: 'Akun Google belum tersambung. Login ulang di dashboard.'}`

- [ ] **Step 1: Tulis tes yang gagal.** Panggil handler langsung dengan `Request`. Mock `auth` dan `runPull` lewat `vi.mock`.

```ts
expect((await POSTjobs(req({ auth: 'Bearer salah' }))).status).toBe(401)
expect((await POSTjobs(req({ auth: `Bearer ${SECRET}` }))).status).toBe(200)
expect((await POSTtarik(reqJson({...}), /*tanpa sesi*/)).status).toBe(401)
expect((await POSTtarik(reqJson({ programIds:['A'], since:'2026-12-05', until:'2026-12-01' }))).status).toBe(400)
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan.** Route memakai `export const runtime = 'nodejs'` dan `export const maxDuration = 300`.
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: cron and manual pull API routes`

---

### Task 9: Halaman dashboard (beranda, Pengaturan, Tarik data)

**Files:**
- Create: `src/app/(admin)/layout.tsx`, `src/app/(admin)/page.tsx`, `src/app/(admin)/pengaturan/page.tsx`, `src/app/(admin)/pengaturan/actions.ts`, `src/app/(admin)/tarik/page.tsx`, `src/components/*`
- Test: `tests/app/pengaturan-actions.test.ts`

**Interfaces:**
- Consumes: `ConfigRepo`, endpoint Task 8
- Produces (server actions): `saveProgram(form: FormData): Promise<{ ok: true } | { ok: false; error: string }>`, `saveKampanye(programId: string, raw: string): Promise<...>`. `raw` berisi satu ID kampanye Meta per baris, boleh dengan nama setelah koma.

Isi halaman:
- **Layout:** sidebar Beranda · Iklan (nonaktif, "segera") · Permintaan (segera) · Analisis (segera) · Inovasi (segera) · Tarik data · Pengaturan. Tombol keluar.
- **Beranda:** kartu "Tarikan terakhir" (waktu dan status per program dari `recentLogs(50)`), lalu daftar merah "Perlu perhatian" berisi entri `gagal` 7 hari terakhir. Kalau token Google belum tersambung, tampilkan banner dengan tautan login ulang.
- **Pengaturan:** tabel program + formulir tambah/ubah (semua field `Program`), textarea kampanye per program, tautan ke spreadsheet program. Field `meta_result_action_type` wajib diisi, dengan petunjuk nilai umum (`offsite_conversion.fb_pixel_purchase`, `offsite_conversion.fb_pixel_lead`, `offsite_conversion.custom.<id>`). Default otomatis dari event optimasi kampanye (spec 6.1) ditunda ke tahap 5 karena butuh membaca setting ad set.
- **Tarik data:** pilih program (multi), tanggal mulai/selesai (default kemarin). Tombol "Pratinjau" menampilkan "N sel akan berubah". Tombol "Tarik sekarang" aktif setelah pratinjau, dengan konfirmasi kalau N > 0. Hasil per program ditampilkan.

- [ ] **Step 1: Tulis tes yang gagal** untuk server actions:

```ts
expect(await saveProgram(fd({ id:'', nama:'Sudan', ... }))).toEqual({ ok:false, error: expect.stringContaining('ID') })
expect(await saveProgram(fd({ ...valid, metabase_card_ids:'abc' }))).toEqual({ ok:false, error: expect.stringContaining('question Metabase') })
expect(await saveProgram(fd({ ...valid, spreadsheet_url:'https://docs.google.com/spreadsheets/d/1Mmj.../edit' }))).toEqual({ ok:true })
// spreadsheet_url dikonversi ke spreadsheetId; meta_ad_account_id 'act_123' dinormalisasi ke '123'
await saveKampanye('sudan', '120201,Sudan Video\n\n120202 \n'); // → 2 kampanye, baris kosong diabaikan, spasi dipangkas
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan** halaman dan actions. Tailwind, tanpa pustaka komponen tambahan.
- [ ] **Step 4: Verifikasi.** `npm test` PASS. `npm run build` PASS. Jalankan `npm run dev` dengan `.env` berisi nilai dummy, buka `/login` dengan Playwright, dan pastikan halaman tampil tanpa error konsol.
- [ ] **Step 5: Commit** `feat: dashboard home, settings and manual pull pages`

---

### Task 10: Deploy ke VPS + panduan penyiapan

**Files:**
- Create: `deploy/Dockerfile`, `deploy/docker-compose.yml`, `deploy/Caddyfile`, `deploy/crontab`, `docs/setup.md`, `README.md`
- Modify: `next.config.ts` (`output: 'standalone'`)

**Interfaces:**
- Consumes: semua endpoint
- Produces: `docker compose -f deploy/docker-compose.yml up -d` menjalankan tiga layanan:
  - `app`: image standalone Next.js, `TZ=Asia/Jakarta`, volume `difund-data:/data` (file token), `env_file: ../.env`
  - `cron`: `alpine` + `curl` + `crond`, `TZ=Asia/Jakarta`, crontab `0 6 * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://app:3000/api/jobs/harian`
  - `caddy`: reverse proxy HTTPS ke `app:3000` untuk domain dari env `DIFUND_DOMAIN`

`docs/setup.md` (bahasa Indonesia, langkah bernomor) harus mencakup:
1. Membuat OAuth Client Google (Web), redirect URI `https://{domain}/api/auth/callback/google`, mengaktifkan Sheets API dan Drive API.
2. Membuat spreadsheet konfigurasi kosong dan menyalin ID-nya ke `CONFIG_SPREADSHEET_ID`.
3. Meta: membuat app tipe Business, System User (Admin) di Business Manager, assign akun iklan, generate token tanpa kedaluwarsa dengan izin `ads_read` dan `ads_management`. Tahap 1 hanya memakai `ads_read`.
4. Metabase: Admin → Authentication → API Keys → buat key. Lalu membuat question sesuai kontrak di Task 5, dengan contoh SQL kerangka yang memakai `{{tanggal_mulai}}`, `{{tanggal_selesai}}`, `[[AND program = {{program}}]]`.
5. Mengisi `.env` dari `.env.example`, `openssl rand -hex 32` untuk `TOKEN_ENC_KEY` dan `CRON_SECRET`.
6. Menjalankan compose, login pertama, isi Pengaturan, uji "Tarik data" untuk kemarin.
7. **Pencocokan wajib:** bandingkan Jangkauan, Klik, Result, dan Biaya hasil tarikan dengan Ads Manager untuk satu kampanye nyata (spec 6.1).

- [ ] **Step 1: Tulis berkas deploy dan dokumen.**
- [ ] **Step 2: Verifikasi.** `docker compose -f deploy/docker-compose.yml config` berhasil (dengan `.env` contoh). `docker build -f deploy/Dockerfile .` berhasil kalau Docker tersedia di lingkungan. Kalau tidak tersedia, catat bahwa langkah ini belum diverifikasi.
- [ ] **Step 3: Commit** `chore: VPS deployment and setup guide`
