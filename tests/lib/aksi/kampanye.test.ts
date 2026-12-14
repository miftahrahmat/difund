import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pilihGambar } from "../../../src/lib/aksi/eksekusi";
import { arsipkanBilaPerlu, jalankanAksi, siapkanIklan, tayangkanIklan, type DepsJalankan } from "../../../src/lib/aksi/jalankan";
import { AksiRepo } from "../../../src/lib/aksi/repo";
import type { AksiMeta, MetaIds, RincianKampanyeBaru } from "../../../src/lib/aksi/types";
import { ConfigRepo } from "../../../src/lib/config/repo";
import type { Program } from "../../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { KontenRepo } from "../../../src/lib/konten/repo";
import type { Konten, UkuranKonten } from "../../../src/lib/konten/types";
import { LaporanRepo } from "../../../src/lib/laporan/repo";
import { berurutan } from "../../../src/lib/perubahan/kunci";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { AlurTidakBoleh } from "../../../src/lib/tugas/alur";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../../src/lib/tugas/repo";
import type { Tugas } from "../../../src/lib/tugas/types";

const CFG = "cfg";
const saved = { ...process.env };

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "ig1", urlTujuan: "", agenUbahLangsung: false,
};

const ACUAN = {
  name: "Broad K1",
  campaign_id: "1",
  campaign: { id: "1", name: "K1", objective: "OUTCOME_SALES", daily_budget: "350000" },
  optimization_goal: "OFFSITE_CONVERSIONS",
  billing_event: "IMPRESSIONS",
  promoted_object: { pixel_id: "px", custom_event_type: "PURCHASE" },
  targeting: { geo_locations: { countries: ["ID"] }, age_min: 18, age_max: 65 },
};

type Panggilan = { method: string; path: string; body: URLSearchParams };
type Galat = { message: string; code: number; error_subcode?: number };

/**
 * Meta palsu: GET dibaca dari tabel; POST ke act_77/<jenis> memberi ID berurutan (kp1, as1, h1, cr1, ad1, …),
 * POST ke ID lain (ubah status) selalu berhasil. `gagalPost` boleh mengembalikan galat Meta untuk satu POST.
 */
function metaPalsu(gagalPost?: (p: Panggilan, n: number) => Galat | undefined) {
  const calls: Panggilan[] = [];
  const hitung: Record<string, number> = {};
  const awalan: Record<string, string> = { campaigns: "kp", adsets: "as", adimages: "h", adcreatives: "cr", ads: "ad" };
  const fn = vi.fn(async (u: unknown, init?: RequestInit) => {
    const url = decodeURIComponent(String(u));
    const method = init?.method ?? "GET";
    const path = new URL(String(u)).pathname.replace(/^\/v[\d.]+\//, "");
    const body = new URLSearchParams(String(init?.body ?? ""));
    const p = { method, path, body };
    calls.push(p);
    const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
    if (method === "GET") {
      if (url.includes("act_77?fields=currency")) return json({ currency: "IDR" });
      if (url.includes("/601?fields=name,campaign_id")) return json(ACUAN);
      if (url.includes("ids=1,2")) {
        return json({
          "1": { id: "1", name: "K1", effective_status: "ACTIVE", objective: "OUTCOME_SALES", daily_budget: "350000" },
          "2": { id: "2", name: "K2", effective_status: "PAUSED", objective: "OUTCOME_SALES", daily_budget: "900000" },
        });
      }
      if (/\/(1|2)\/adsets/.test(url)) return json({ data: [] });
      throw new Error(`tak terduga: GET ${url}`);
    }
    const jenis = path.startsWith("act_77/") ? path.slice("act_77/".length) : "";
    const n = (hitung[jenis || path] = (hitung[jenis || path] ?? 0) + 1);
    const g = gagalPost?.(p, n);
    if (g) return json({ error: g }, 400);
    if (!jenis) return json({ success: true });
    const id = `${awalan[jenis]}${n}`;
    return jenis === "adimages" ? json({ images: { "x.png": { hash: id } } }) : json({ id });
  });
  return { fn, calls, posts: () => calls.filter((c) => c.method === "POST") };
}

let gw: FakeSheetsGateway;
let meta: ReturnType<typeof metaPalsu>;
let d: DepsJalankan;
let config: ConfigRepo;
let unduh: ReturnType<typeof vi.fn>;
let konten: Tugas[];

function pasangFetch(gagalPost?: Parameters<typeof metaPalsu>[0]) {
  meta = metaPalsu(gagalPost);
  d.fetchImpl = meta.fn as unknown as typeof fetch;
}

beforeEach(async () => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  delete process.env.META_API_VERSION;
  resetEnvCacheForTests();
  gw = new FakeSheetsGateway();
  config = new ConfigRepo(gw, CFG);
  await config.ensureTabs();
  await config.upsertProgram(program);
  await config.setKampanye("sudan", [
    { programId: "sudan", metaCampaignId: "1", nama: "K1" },
    { programId: "sudan", metaCampaignId: "2", nama: "K2" },
  ]);
  unduh = vi.fn(async (id: string) => ({ data: Buffer.from(`img-${id}`), mimeType: "image/png", nama: id }));
  meta = metaPalsu();
  d = {
    repos: {
      keputusan: new KeputusanRepo(gw, CFG),
      tugas: new TugasRepo(gw, CFG),
      riwayat: new RiwayatRepo(gw, CFG),
      laporan: new LaporanRepo(gw, CFG),
      konten: new KontenRepo(gw, CFG),
      aksi: new AksiRepo(gw, CFG),
      config,
    },
    drive: { unduh } as never,
    fetchImpl: meta.fn as unknown as typeof fetch,
    now: () => new Date(),
    sisaBudget: vi.fn(async () => 100_000_000),
  };
  konten = await d.repos.tugas.createMany(
    [1, 2, 3].map((n) => ({
      keputusanId: "k", indukId: "", programId: "sudan", jenis: "konten gambar" as const, peran: "desainer" as const,
      judul: `G${n}`, isi: "", status: "disetujui" as const,
    })),
  );
  const baris = (t: Tugas, ukuran: UkuranKonten): Konten => ({
    id: `knt_${t.id}_${ukuran}`, tugasId: t.id, versi: 1, ukuran, driveFileId: `f_${t.judul}_${ukuran}`,
    namaFile: `v1-${ukuran}-1.png`, tautanDesain: "", fotoDipakai: [], teksUtama: `Utama ${t.judul}`,
    judul: `Judul ${t.judul}`, deskripsi: "Desk", cta: "Donasi", dibuat: "2026-12-10T00:00:00.000Z",
    media: "gambar", sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "",
  });
  await d.repos.konten.appendMany(konten.flatMap((t) => [baris(t, "1080x1350"), baris(t, "1080x1920")]));
});
afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

const rincian = (o: Partial<RincianKampanyeBaru> = {}): RincianKampanyeBaru => ({
  kampanye: { nama: "Sudan Desember", anggaranHarian: 300000, acuanAdsetId: "601", alasan: "CPR 30 hari Rp20.000" },
  adset: [
    { nama: "Pria 25–44", umurMin: 25, umurMaks: 44, gender: "pria", penempatan: "otomatis" },
    { nama: "Wanita 35–54", umurMin: 35, umurMaks: 54, gender: "wanita", penempatan: "otomatis" },
  ],
  iklan: konten.map((t, n) => ({ kontenTugasId: t.id, versi: 1, namaIklan: `Varian ${"ABC"[n]}`, cta: "LEARN_MORE" as const })),
  urlTujuan: "",
  ...o,
});

async function kampanyeBaru(
  r: RincianKampanyeBaru = rincian(),
  patch: Partial<Pick<AksiMeta, "meta" | "status" | "pesan">> = {},
): Promise<{ t: Tugas; a: AksiMeta }> {
  const [t] = await d.repos.tugas.createMany([
    {
      keputusanId: "k", indukId: "", programId: "sudan", jenis: "kampanye baru", peran: "pengelola iklan",
      judul: "Kampanye Sudan", isi: "", status: "menunggu persetujuan",
    },
  ]);
  let a = await d.repos.aksi.simpanRencana({ tugasId: t.id, programId: "sudan", jenis: "kampanye baru", rincian: r });
  if (Object.keys(patch).length > 0) a = (await d.repos.aksi.ubah(a.id, patch)) as AksiMeta;
  return { t, a };
}

/** Meta lengkap untuk rincian bawaan (2 ad set × 3 iklan). */
const metaLengkap = (): MetaIds => ({
  kampanyeId: "kp1",
  adsetIds: ["as1", "as2"],
  materi: Object.fromEntries(konten.map((t, n) => [t.id, { hashFeed: `h${2 * n + 1}`, hashStory: `h${2 * n + 2}`, creativeId: `cr${n + 1}`, cta: "LEARN_MORE" }])),
  iklanIds: Object.fromEntries(
    [0, 1].flatMap((s) => konten.map((t, n) => [`${s}:${t.id}`, `ad${s * 3 + n + 1}`])),
  ),
});

const tolak = (p: Promise<unknown>, pesan: string) => expect(p).rejects.toThrow(new AlurTidakBoleh(pesan));
const pathPost = () => meta.posts().map((c) => c.path);
const POST_LENGKAP = [
  "act_77/campaigns",
  "act_77/adsets",
  "act_77/adsets",
  ...[1, 2, 3].flatMap(() => ["act_77/adimages", "act_77/adimages", "act_77/adcreatives"]),
  ...Array(6).fill("act_77/ads"),
];

describe("pilihGambar", () => {
  const b = (ukuran: UkuranKonten, namaFile: string) => ({ ukuran, namaFile }) as Konten;
  it("feed 1080x1350 lalu 1080x1080; story 1080x1920; namaFile paling awal", () => {
    expect(pilihGambar([b("1080x1080", "a"), b("1080x1350", "c"), b("1080x1350", "b"), b("1080x1920", "s")])).toEqual({
      feed: b("1080x1350", "b"),
      story: b("1080x1920", "s"),
    });
    expect(pilihGambar([b("1080x1080", "z"), b("1080x1080", "y")])).toEqual({ feed: b("1080x1080", "y"), story: undefined });
    expect(pilihGambar([])).toEqual({ feed: undefined, story: undefined });
  });
});

describe("siapkan kampanye baru", () => {
  it("siapkan membuat 1 kampanye, N ad set, materi per konten, N×M iklan PAUSED lalu status disiapkan", async () => {
    const { t } = await kampanyeBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a).toMatchObject({ status: "disiapkan", pesan: "", meta: metaLengkap() });
    expect(await d.repos.aksi.getByTugas(t.id)).toMatchObject({ status: "disiapkan", meta: metaLengkap() });

    const posts = meta.posts();
    const kampanye = posts.find((c) => c.path === "act_77/campaigns")!.body;
    expect(Object.fromEntries(kampanye)).toEqual({
      name: "Sudan Desember", objective: "OUTCOME_SALES", status: "PAUSED", buying_type: "AUCTION",
      special_ad_categories: "[]", daily_budget: "300000", bid_strategy: "LOWEST_COST_WITHOUT_CAP",
    });
    const adsets = posts.filter((c) => c.path === "act_77/adsets").map((c) => c.body);
    expect(adsets.map((b) => [b.get("name"), b.get("campaign_id"), b.get("status"), b.get("daily_budget")])).toEqual([
      ["Pria 25–44", "kp1", "PAUSED", null],
      ["Wanita 35–54", "kp1", "PAUSED", null],
    ]);
    expect(JSON.parse(adsets[1].get("targeting")!)).toMatchObject({ age_min: 35, age_max: 54, genders: [2] });
    const creatives = posts.filter((c) => c.path === "act_77/adcreatives").map((c) => c.body.get("name"));
    expect(creatives).toEqual(konten.map((k) => `Difund ${t.id} ${k.id} v1`));
    const ads = posts.filter((c) => c.path === "act_77/ads").map((c) => c.body);
    expect(ads.map((b) => [b.get("name"), b.get("adset_id"), JSON.parse(b.get("creative")!).creative_id, b.get("status")])).toEqual([
      ["Varian A · Pria 25–44", "as1", "cr1", "PAUSED"],
      ["Varian B · Pria 25–44", "as1", "cr2", "PAUSED"],
      ["Varian C · Pria 25–44", "as1", "cr3", "PAUSED"],
      ["Varian A · Wanita 35–54", "as2", "cr1", "PAUSED"],
      ["Varian B · Wanita 35–54", "as2", "cr2", "PAUSED"],
      ["Varian C · Wanita 35–54", "as2", "cr3", "PAUSED"],
    ]);
    expect(unduh).toHaveBeenCalledTimes(6);
    expect((await d.repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
  });

  it("satu ad set: nama iklan tanpa nama ad set, dipotong di 200 karakter", async () => {
    const r = rincian();
    r.adset = [r.adset[0]];
    r.iklan[0] = { ...r.iklan[0], namaIklan: "x".repeat(250) };
    const { t } = await kampanyeBaru(r);
    expect((await siapkanIklan(d, t.id)).status).toBe("disiapkan");
    const nama = meta.posts().filter((c) => c.path === "act_77/ads").map((c) => c.body.get("name"));
    expect(nama).toEqual(["x".repeat(200), "Varian B", "Varian C"]);
  });

  it("urutan POST: campaigns → adsets → adimages/adcreatives → ads", async () => {
    const { t } = await kampanyeBaru();
    await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(POST_LENGKAP);
  });

  it("ID disimpan segera: gagal di iklan ke-4, klik lagi tidak membuat ulang kampanye/ad set/creative/3 iklan pertama", async () => {
    pasangFetch((p, n) =>
      p.path === "act_77/ads" && n === 4 ? { message: "Service temporarily unavailable", code: 2 } : undefined,
    );
    const { t } = await kampanyeBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a.status).toBe("gagal");
    expect(a.pesan).toBe("Buat iklan Varian A · Wanita 35–54: Meta API: Service temporarily unavailable (kode 2)");
    const tersimpan = (await d.repos.aksi.getByTugas(t.id))!.meta;
    expect(tersimpan).toMatchObject({ kampanyeId: "kp1", adsetIds: ["as1", "as2"] });
    expect(Object.values(tersimpan.iklanIds ?? {})).toEqual(["ad1", "ad2", "ad3"]);
    expect(await config.listKampanye("sudan")).toHaveLength(2);

    pasangFetch();
    unduh.mockClear();
    const b = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/ads", "act_77/ads", "act_77/ads"]);
    expect(unduh).not.toHaveBeenCalled();
    expect(b.status).toBe("disiapkan");
    expect(Object.values(b.meta.iklanIds ?? {})).toEqual(["ad1", "ad2", "ad3", "ad1", "ad2", "ad3"]);
    expect(Object.keys(b.meta.iklanIds ?? {})).toHaveLength(6);
  });

  it("gagal di ad set kedua: klik lagi hanya membuat ad set kedua dan sisanya", async () => {
    pasangFetch((p, n) => (p.path === "act_77/adsets" && n === 2 ? { message: "Invalid parameter", code: 100 } : undefined));
    const { t } = await kampanyeBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a.pesan).toBe("Buat ad set Wanita 35–54: Meta API: Invalid parameter (kode 100)");
    expect(a.meta).toMatchObject({ kampanyeId: "kp1", adsetIds: ["as1"] });
    pasangFetch();
    expect((await siapkanIklan(d, t.id)).status).toBe("disiapkan");
    expect(pathPost()).toEqual(POST_LENGKAP.slice(2));
  });

  it("konten tanpa gambar feed atau story ditolak sebelum objek apa pun dibuat", async () => {
    // Repo hanya menyimpan ukuran yang dikenal; baris berukuran lain dipancing lewat list.
    const asli = d.repos.konten.list.bind(d.repos.konten);
    vi.spyOn(d.repos.konten, "list").mockImplementation(async (q) =>
      (await asli(q)).map((b) => (b.tugasId === konten[2].id ? { ...b, ukuran: "1200x628" as UkuranKonten } : b)),
    );
    const { t } = await kampanyeBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a.status).toBe("gagal");
    expect(a.pesan).toBe(
      "Konten iklan Varian C tidak punya gambar feed (1080x1350 atau 1080x1080) atau story (1080x1920)",
    );
    expect(meta.posts()).toEqual([]);
  });

  it("CTA ditolak (100/1885396) → creative konten itu dibuat ulang LEARN_MORE, iklan dicoba sekali lagi", async () => {
    // Creative cr2 (konten kedua, DONATE_NOW) ditolak Meta saat dipakai iklan.
    pasangFetch((p) =>
      p.path === "act_77/ads" && JSON.parse(p.body.get("creative")!).creative_id === "cr2"
        ? { message: "Invalid parameter", code: 100, error_subcode: 1885396 }
        : undefined,
    );
    const r = rincian();
    r.iklan[1] = { ...r.iklan[1], cta: "DONATE_NOW" };
    const { t, a: awal } = await kampanyeBaru(r);
    const a = await siapkanIklan(d, t.id);
    expect(a.status).toBe("disiapkan");
    const k2 = konten[1].id;
    expect(a.meta.materi?.[k2]).toMatchObject({ creativeId: "cr4", cta: "LEARN_MORE" });
    expect(a.meta.materi?.[konten[0].id]).toMatchObject({ creativeId: "cr1", cta: "LEARN_MORE" });
    const creatives = meta.posts().filter((c) => c.path === "act_77/adcreatives");
    expect(creatives).toHaveLength(4);
    expect(JSON.parse(creatives[1].body.get("asset_feed_spec")!).call_to_action_types).toEqual(["DONATE_NOW"]);
    expect(JSON.parse(creatives[3].body.get("asset_feed_spec")!).call_to_action_types).toEqual(["LEARN_MORE"]);
    expect(creatives[3].body.get("name")).toBe(`Difund ${t.id} ${k2} v1`);
    const ads = meta.posts().filter((c) => c.path === "act_77/ads").map((c) => JSON.parse(c.body.get("creative")!).creative_id);
    expect(ads).toEqual(["cr1", "cr2", "cr4", "cr3", "cr1", "cr4", "cr3"]);
    expect(a.pesan).toBe(
      "Tombol iklan Varian B (Donasi Sekarang) memakai Pelajari Selengkapnya: Meta tidak menerima tombol itu untuk kampanye ini bila gambar feed dan story dipisah.",
    );
    expect(awal.status).toBe("rencana");
  });

  it("setelah semua objek ada, kampanye dicatat di tab Kampanye program sekali (klik ulang tidak menambah)", async () => {
    const tambah = vi.spyOn(config, "tambahKampanye").mockRejectedValueOnce(new Error("Google 503"));
    const { t } = await kampanyeBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a).toMatchObject({ status: "gagal", pesan: "Google 503", meta: metaLengkap() });
    expect(await config.listKampanye("sudan")).toHaveLength(2);

    pasangFetch();
    expect((await siapkanIklan(d, t.id)).status).toBe("disiapkan");
    expect(meta.posts()).toEqual([]);
    const baru = { programId: "sudan", metaCampaignId: "kp1", nama: "Sudan Desember" };
    expect((await config.listKampanye("sudan")).filter((k) => k.metaCampaignId === "kp1")).toEqual([baru]);

    await d.repos.aksi.ubah((await d.repos.aksi.getByTugas(t.id))!.id, { status: "gagal" });
    expect((await siapkanIklan(d, t.id)).status).toBe("disiapkan");
    expect(await config.listKampanye("sudan")).toEqual([
      { programId: "sudan", metaCampaignId: "1", nama: "K1" },
      { programId: "sudan", metaCampaignId: "2", nama: "K2" },
      baru,
    ]);
    expect(tambah).toHaveBeenCalledTimes(3);
  });

  it("aksi disiapkan atau selesai tidak bisa disiapkan lagi", async () => {
    const { t } = await kampanyeBaru(rincian(), { status: "disiapkan", meta: metaLengkap() });
    await tolak(siapkanIklan(d, t.id), "Kampanye sudah disiapkan di Meta");
    const { t: t2 } = await kampanyeBaru(rincian(), { status: "selesai", meta: metaLengkap() });
    await tolak(siapkanIklan(d, t2.id), "Aksi ini sudah tidak bisa disiapkan");
    expect(meta.fn).not.toHaveBeenCalled();
  });

  it("jalankanAksi menolak kampanye baru", async () => {
    const { t } = await kampanyeBaru();
    await tolak(jalankanAksi(d, t.id), "Kampanye baru dijalankan lewat Siapkan di Meta lalu Tayangkan");
  });
});

describe("tayangkan kampanye baru", () => {
  it("tayangkan: ACTIVE untuk semua iklan, lalu ad set, lalu kampanye terakhir; tugas disetujui", async () => {
    await config.tambahKampanye("sudan", { metaCampaignId: "kp1", nama: "Sudan Desember" });
    const { t } = await kampanyeBaru(rincian(), { status: "disiapkan", meta: metaLengkap() });
    const a = await tayangkanIklan(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("status")])).toEqual([
      ...["ad1", "ad2", "ad3", "ad4", "ad5", "ad6"].map((id) => [id, "ACTIVE"]),
      ["as1", "ACTIVE"],
      ["as2", "ACTIVE"],
      ["kp1", "ACTIVE"],
    ]);
    expect(a).toMatchObject({ status: "selesai", pesan: "Kampanye ditayangkan: 2 ad set, 6 iklan (kampanye ID kp1)" });
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
    expect((await config.listKampanye("sudan")).filter((k) => k.metaCampaignId === "kp1")).toHaveLength(1);
  });

  it("tayangkan dari gagal dengan semua ID: kampanye yang belum tercatat ikut dicatat", async () => {
    const { t } = await kampanyeBaru(rincian(), { status: "gagal", meta: metaLengkap() });
    expect((await tayangkanIklan(d, t.id)).status).toBe("selesai");
    expect((await config.listKampanye("sudan")).map((k) => k.metaCampaignId)).toEqual(["1", "2", "kp1"]);
  });

  it("tayangkan menolak 'Siapkan kampanye di Meta dulu' bila ada ID yang belum terbentuk", async () => {
    const { t } = await kampanyeBaru();
    await tolak(tayangkanIklan(d, t.id), "Siapkan kampanye di Meta dulu");
    const kurangIklan = metaLengkap();
    delete kurangIklan.iklanIds![`1:${konten[2].id}`];
    const { t: t2 } = await kampanyeBaru(rincian(), { status: "gagal", meta: kurangIklan });
    await tolak(tayangkanIklan(d, t2.id), "Siapkan kampanye di Meta dulu");
    const { t: t3 } = await kampanyeBaru(rincian(), { status: "gagal", meta: { ...metaLengkap(), adsetIds: ["as1"] } });
    await tolak(tayangkanIklan(d, t3.id), "Siapkan kampanye di Meta dulu");
    const { t: t4 } = await kampanyeBaru(rincian(), { status: "gagal", meta: { ...metaLengkap(), kampanyeId: undefined } });
    await tolak(tayangkanIklan(d, t4.id), "Siapkan kampanye di Meta dulu");
    expect(meta.fn).not.toHaveBeenCalled();
  });

  it("tayangkan ulang setelah kampanye sudah ACTIVE di Meta: anggarannya tidak dihitung dua kali", async () => {
    await config.tambahKampanye("sudan", { metaCampaignId: "kp1", nama: "Sudan Desember" });
    // (K1 350.000 + baru 300.000) × 14 = 9.100.000: cukup untuk anggaran kampanye ini sekali, tidak dua kali.
    d.sisaBudget = vi.fn(async () => 9_100_000);
    const asli = meta.fn.getMockImplementation()!;
    meta.fn.mockImplementation(async (u: unknown, init?: RequestInit) => {
      const url = decodeURIComponent(String(u));
      const json = (x: unknown) => new Response(JSON.stringify(x));
      if (url.includes("ids=1,2,kp1")) {
        return json({
          "1": { id: "1", name: "K1", effective_status: "ACTIVE", objective: "OUTCOME_SALES", daily_budget: "350000" },
          "2": { id: "2", name: "K2", effective_status: "PAUSED", objective: "OUTCOME_SALES", daily_budget: "900000" },
          kp1: { id: "kp1", name: "Sudan Desember", effective_status: "ACTIVE", objective: "OUTCOME_SALES", daily_budget: "300000" },
        });
      }
      if (url.includes("/kp1/adsets")) return json({ data: [] });
      return asli(u, init);
    });
    // Tayangkan sebelumnya sudah menyalakan kampanye, tetapi responsnya hilang: aksi tercatat gagal.
    const { t } = await kampanyeBaru(rincian(), { status: "gagal", meta: metaLengkap() });
    const a = await tayangkanIklan(d, t.id);
    expect(a).toMatchObject({ status: "selesai" });
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
  });

  it("plafon dan tulisan ACTIVE berjalan di kunci per program yang sama dengan perubahan langsung", async () => {
    const { t } = await kampanyeBaru(rincian(), { status: "disiapkan", meta: metaLengkap() });
    let lepas!: () => void;
    const tahan = berurutan("sudan", () => new Promise<void>((r) => (lepas = r)));
    const tayang = tayangkanIklan(d, t.id);
    await new Promise((r) => setTimeout(r, 20));
    // Selama perubahan langsung lain memegang kunci program: tidak ada pembacaan plafon atau tulisan ke Meta.
    expect(meta.fn).not.toHaveBeenCalled();
    lepas();
    await tahan;
    expect((await tayang).status).toBe("selesai");
    expect(meta.posts()).toHaveLength(9);
  });

  it("galat Meta saat tayang: aksi gagal, kampanye tidak dinyalakan, bisa dicoba lagi", async () => {
    pasangFetch((p) => (p.path === "as2" ? { message: "Service temporarily unavailable", code: 2 } : undefined));
    const { t } = await kampanyeBaru(rincian(), { status: "disiapkan", meta: metaLengkap() });
    const a = await tayangkanIklan(d, t.id);
    expect(a.status).toBe("gagal");
    expect(pathPost()).not.toContain("kp1");
    pasangFetch();
    expect((await tayangkanIklan(d, t.id)).status).toBe("selesai");
  });
});

describe("arsip kampanye baru", () => {
  it("arsip sebelum revisi: kampanye ARCHIVED dan dihapus dari tab Kampanye", async () => {
    await config.tambahKampanye("sudan", { metaCampaignId: "kp1", nama: "Sudan Desember" });
    const { t } = await kampanyeBaru(rincian(), { status: "disiapkan", meta: metaLengkap() });
    await arsipkanBilaPerlu(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("status")])).toEqual([["kp1", "ARCHIVED"]]);
    expect((await config.listKampanye("sudan")).map((k) => k.metaCampaignId)).toEqual(["1", "2"]);
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
  });

  it("kampanye sudah tidak ada (kode 100, subkode 33) dianggap terarsip; gagal sebagian juga diarsipkan", async () => {
    pasangFetch((p) => (p.path === "kp1" ? { message: "Object does not exist", code: 100, error_subcode: 33 } : undefined));
    const { t } = await kampanyeBaru(rincian(), { status: "gagal", meta: { kampanyeId: "kp1", adsetIds: ["as1"] } });
    await arsipkanBilaPerlu(d, t.id);
    expect(pathPost()).toEqual(["kp1"]);
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
  });

  it("galat lain: dilempar, kampanye tetap di tab, aksi tidak berubah", async () => {
    pasangFetch((p) => (p.path === "kp1" ? { message: "Permissions error", code: 200 } : undefined));
    await config.tambahKampanye("sudan", { metaCampaignId: "kp1", nama: "Sudan Desember" });
    const { t } = await kampanyeBaru(rincian(), { status: "disiapkan", meta: metaLengkap() });
    await expect(arsipkanBilaPerlu(d, t.id)).rejects.toThrow("Meta API: Permissions error");
    expect((await config.listKampanye("sudan")).map((k) => k.metaCampaignId)).toContain("kp1");
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("disiapkan");
  });
});
