import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UkuranKonten } from "../../../src/lib/konten/types";
import {
  arsipkanBilaPerlu,
  jalankanAksi,
  siapkanIklan,
  tayangkanIklan,
  type DepsJalankan,
} from "../../../src/lib/aksi/jalankan";
import { AksiRepo } from "../../../src/lib/aksi/repo";
import type { AksiMeta, RincianAnggaran, RincianIklanBaru, RincianJeda, RincianTarget } from "../../../src/lib/aksi/types";
import type { Program } from "../../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { KontenRepo } from "../../../src/lib/konten/repo";
import { LaporanRepo } from "../../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { AlurTidakBoleh } from "../../../src/lib/tugas/alur";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../../src/lib/tugas/repo";
import type { JenisTugas, Tugas, TugasStatus } from "../../../src/lib/tugas/types";

const CFG = "cfg";
const saved = { ...process.env };

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "ig1", urlTujuan: "", agenUbahLangsung: false,
};

type Rute = { m?: "GET" | "POST"; k: string; res: unknown; status?: number };
type Panggilan = { method: string; url: string; path: string; body: URLSearchParams };

/** fetch Meta palsu: GET dicocokkan dengan potongan URL, POST dengan path persis; semua panggilan direkam. */
function metaPalsu(rute: Rute[]) {
  const calls: Panggilan[] = [];
  let nHash = 0;
  const fn = vi.fn(async (u: unknown, init?: RequestInit) => {
    const url = decodeURIComponent(String(u));
    const method = init?.method ?? "GET";
    const path = new URL(String(u)).pathname.replace(/^\/v[\d.]+\//, "");
    const body = new URLSearchParams(String(init?.body ?? ""));
    calls.push({ method, url, path, body });
    if (method === "POST" && path === "act_77/adimages" && !rute.some((r) => r.k === path)) {
      nHash++;
      return new Response(JSON.stringify({ images: { "x.png": { hash: `h${nHash}` } } }));
    }
    const r = rute.find((x) => (x.m ?? "GET") === method && (method === "POST" ? path === x.k : url.includes(x.k)));
    if (!r) throw new Error(`tak terduga: ${method} ${url}`);
    return new Response(JSON.stringify(r.res), { status: r.status ?? 200 });
  });
  return {
    fn,
    calls,
    posts: () => calls.filter((c) => c.method === "POST"),
  };
}

const GALAT_PARAM = { error: { message: "Invalid parameter", code: 100 } };

const RUTE_DASAR: Rute[] = [
  { k: "/555?", res: { campaign_id: "1", is_dynamic_creative: false, name: "AS 1", effective_status: "ACTIVE" } },
  { k: "act_77?fields=currency", res: { currency: "IDR" } },
  { k: "/888?", res: { campaign_id: "2", name: "Iklan A", effective_status: "ACTIVE" } },
  { k: "/1?fields=id,name", res: { id: "1", name: "Kampanye Satu", effective_status: "ACTIVE" } },
  { k: "/600?fields=campaign_id", res: { campaign_id: "2", name: "AS CBO", effective_status: "ACTIVE" } },
  {
    k: "/600?fields=name,daily_budget",
    res: { name: "AS CBO", campaign: { id: "2", name: "K2", daily_budget: "50000" } },
  },
  { m: "POST", k: "act_77/adcreatives", res: { id: "cr1" } },
  { m: "POST", k: "act_77/ads", res: { id: "ad1" } },
  { m: "POST", k: "ad1", res: { success: true } },
  { m: "POST", k: "888", res: { success: true } },
  { m: "POST", k: "1", res: { success: true } },
  { m: "POST", k: "2", res: { success: true } },
];

let gw: FakeSheetsGateway;
let meta: ReturnType<typeof metaPalsu>;
let d: DepsJalankan;
let appendLog: ReturnType<typeof vi.fn>;
let unduh: ReturnType<typeof vi.fn>;
let kontenTugas: Tugas;

function pasangFetch(rute: Rute[]) {
  meta = metaPalsu(rute);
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
  gw.seedTab(CFG, "Program", [["id"]]);
  appendLog = vi.fn(async () => {});
  unduh = vi.fn(async (id: string) => ({ data: Buffer.from(`img-${id}`), mimeType: "image/png", nama: id }));
  meta = metaPalsu(RUTE_DASAR);
  d = {
    repos: {
      keputusan: new KeputusanRepo(gw, CFG),
      tugas: new TugasRepo(gw, CFG),
      riwayat: new RiwayatRepo(gw, CFG),
      laporan: new LaporanRepo(gw, CFG),
      konten: new KontenRepo(gw, CFG),
      aksi: new AksiRepo(gw, CFG),
      config: {
        getProgram: vi.fn(async (id: string) => (id === "sudan" ? program : null)),
        listKampanye: vi.fn(async (pid?: string) =>
          pid === "sudan"
            ? [
                { programId: "sudan", metaCampaignId: "1", nama: "K1" },
                { programId: "sudan", metaCampaignId: "2", nama: "K2" },
              ]
            : [],
        ),
        appendLog,
      } as never,
    },
    drive: { unduh } as never,
    fetchImpl: meta.fn as unknown as typeof fetch,
    now: () => new Date(),
    sisaBudget: vi.fn(async () => 100_000_000),
  };
  const [kt] = await d.repos.tugas.createMany([
    { keputusanId: "k", indukId: "", programId: "sudan", jenis: "konten gambar", peran: "desainer", judul: "G", isi: "", status: "disetujui" },
  ]);
  kontenTugas = kt;
  const baris = (id: string, versi: number, ukuran: UkuranKonten, namaFile: string, driveFileId: string) => ({
    id, tugasId: kt.id, versi, ukuran, driveFileId, namaFile, tautanDesain: "", fotoDipakai: [],
    teksUtama: `Utama v${versi}`, judul: `Judul v${versi}`, deskripsi: "Desk", cta: "Donasi", dibuat: "2026-12-10T00:00:00.000Z",
    media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "",
  });
  await d.repos.konten.appendMany([
    baris("knt_0", 1, "1080x1080", "v1-1080x1080-1.png", "f_lama"),
    baris("knt_1", 2, "1080x1080", "v2-1080x1080-2.png", "f_feed_b"),
    baris("knt_2", 2, "1080x1920", "v2-1080x1920-1.png", "f_story"),
    baris("knt_3", 2, "1080x1080", "v2-1080x1080-1.png", "f_feed_a"),
  ]);
});
afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

async function tugasMeta(jenis: JenisTugas, status: TugasStatus = "menunggu persetujuan"): Promise<Tugas> {
  const [t] = await d.repos.tugas.createMany([
    { keputusanId: "k", indukId: "", programId: "sudan", jenis, peran: "pengelola iklan", judul: "Iklan Sudan", isi: "", status },
  ]);
  return t;
}

const rincianIklan = (): RincianIklanBaru => ({
  kontenTugasId: kontenTugas.id, versi: 2, adsetId: "555", namaIklan: "Iklan v2", urlTujuan: "", cta: "DONATE_NOW",
});

async function iklanBaru(
  patch: Partial<Pick<AksiMeta, "meta" | "status" | "pesan">> = {},
  status: TugasStatus = "menunggu persetujuan",
): Promise<{ t: Tugas; a: AksiMeta }> {
  const t = await tugasMeta("iklan baru", status);
  let a = await d.repos.aksi.simpanRencana({ tugasId: t.id, programId: "sudan", jenis: "iklan baru", rincian: rincianIklan() });
  if (Object.keys(patch).length > 0) a = (await d.repos.aksi.ubah(a.id, patch)) as AksiMeta;
  return { t, a };
}

const tolak = (p: Promise<unknown>, pesan: string) => expect(p).rejects.toThrow(new AlurTidakBoleh(pesan));
const pathPost = () => meta.posts().map((c) => c.path);

describe("siapkanIklan", () => {
  it("feed memakai gambar 4:5 (1080x1350) bila ada", async () => {
    await d.repos.konten.appendMany([
      {
        id: "knt_45", tugasId: kontenTugas.id, versi: 2, ukuran: "1080x1350", driveFileId: "f_potret", namaFile: "v2-1080x1350-1.png",
        tautanDesain: "", fotoDipakai: [], teksUtama: "Utama v2", judul: "Judul v2", deskripsi: "Desk", cta: "Donasi", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", dibuat: "2026-12-10T00:00:00.000Z",
      },
    ]);
    const { t } = await iklanBaru();
    await siapkanIklan(d, t.id);
    expect(unduh.mock.calls.map((c) => c[0])).toEqual(["f_potret", "f_story"]);
  });
  it("sukses dua ukuran: adimages ×2, adcreatives (asset_feed_spec), ads PAUSED; aksi disiapkan; tugas tetap menunggu", async () => {
    const { t } = await iklanBaru();
    const a = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/adimages", "act_77/adimages", "act_77/adcreatives", "act_77/ads"]);
    const [imgFeed, imgStory, creative, ad] = meta.posts();
    // feed = 1080x1080 dengan namaFile paling awal; story = 1080x1920
    expect(imgFeed.body.get("bytes")).toBe(Buffer.from("img-f_feed_a").toString("base64"));
    expect(imgStory.body.get("bytes")).toBe(Buffer.from("img-f_story").toString("base64"));
    expect(unduh.mock.calls.map((c) => c[0])).toEqual(["f_feed_a", "f_story"]);
    expect(creative.body.get("name")).toBe(`Difund ${t.id} v2`);
    const afs = JSON.parse(creative.body.get("asset_feed_spec") ?? "{}");
    expect(afs.images).toEqual([
      { hash: "h1", adlabels: [{ name: "feed" }] },
      { hash: "h2", adlabels: [{ name: "story" }] },
    ]);
    expect(afs.bodies[0].text).toBe("Utama v2");
    expect(afs.titles[0].text).toBe("Judul v2");
    expect(afs.link_urls[0].website_url).toBe("https://www.amalsholeh.com/sudan-bantu");
    expect(JSON.parse(creative.body.get("object_story_spec") ?? "{}")).toEqual({ page_id: "pg1", instagram_user_id: "ig1" });
    expect(ad.body.get("status")).toBe("PAUSED");
    expect(ad.body.get("name")).toBe("Iklan v2");
    expect(ad.body.get("adset_id")).toBe("555");
    expect(JSON.parse(ad.body.get("creative") ?? "{}")).toEqual({ creative_id: "cr1" });

    expect(a).toMatchObject({ status: "disiapkan", pesan: "", meta: { hashFeed: "h1", hashStory: "h2", creativeId: "cr1", adId: "ad1" } });
    expect(await d.repos.aksi.getByTugas(t.id)).toMatchObject({ status: "disiapkan", meta: a.meta });
    expect((await d.repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
    expect(appendLog).not.toHaveBeenCalled();
  });

  it("dilanjutkan dari gagal dengan hash tersimpan: tanpa adimages, ada adcreatives dan ads", async () => {
    const { t } = await iklanBaru({ status: "gagal", pesan: "x", meta: { hashFeed: "h1", hashStory: "h2" } });
    const a = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/adcreatives", "act_77/ads"]);
    expect(unduh).not.toHaveBeenCalled();
    expect(a).toMatchObject({ status: "disiapkan", meta: { hashFeed: "h1", hashStory: "h2", creativeId: "cr1", adId: "ad1" } });
  });

  it("creative sudah ada tanpa adId: hanya ads", async () => {
    const { t } = await iklanBaru({ status: "gagal", meta: { hashFeed: "h1", hashStory: "h2", creativeId: "cr9" } });
    const a = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/ads"]);
    expect(JSON.parse(meta.posts()[0].body.get("creative") ?? "{}")).toEqual({ creative_id: "cr9" });
    expect(a.meta).toEqual({ hashFeed: "h1", hashStory: "h2", creativeId: "cr9", adId: "ad1" });
  });

  it("gagal di creative: aksi gagal, pesan Meta, hash tersimpan, satu entri Log hari ini (WIB)", async () => {
    pasangFetch([{ m: "POST", k: "act_77/adcreatives", res: GALAT_PARAM, status: 400 }, ...RUTE_DASAR]);
    d.now = () => new Date("2026-12-12T20:00:00.000Z"); // 03:00 WIB tanggal 13
    const { t } = await iklanBaru();
    const a = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/adimages", "act_77/adimages", "act_77/adcreatives"]);
    expect(a).toMatchObject({ status: "gagal", pesan: "Buat creative (Page/Instagram): Meta API: Invalid parameter (kode 100)", meta: { hashFeed: "h1", hashStory: "h2" } });
    expect(a.meta.creativeId).toBeUndefined();
    expect(await d.repos.aksi.getByTugas(t.id)).toMatchObject({ status: "gagal", meta: { hashFeed: "h1", hashStory: "h2" } });
    expect(appendLog).toHaveBeenCalledTimes(1);
    expect(appendLog).toHaveBeenCalledWith([
      {
        waktu: "2026-12-12T20:00:00.000Z",
        jenis: "meta",
        programId: "sudan",
        tanggalMulai: "2026-12-13",
        tanggalSelesai: "2026-12-13",
        status: "gagal",
        pesan: "Iklan Sudan: Buat creative (Page/Instagram): Meta API: Invalid parameter (kode 100)",
      },
    ]);
    expect((await d.repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
  });

  it("tombol ditolak untuk creative dinamis: creative dibuat ulang dengan LEARN_MORE, iklan dibuat, pesan menjelaskan", async () => {
    pasangFetch(RUTE_DASAR);
    const asli = meta.fn.getMockImplementation()!;
    let tolak = true;
    meta.fn.mockImplementation(async (u: unknown, init?: RequestInit) => {
      if (tolak && init?.method === "POST" && String(u).includes("act_77/ads")) {
        tolak = false;
        await asli(u, init); // tetap direkam
        const galat = { error: { message: "Invalid parameter", code: 100, error_subcode: 1885396 } };
        return new Response(JSON.stringify(galat), { status: 400 });
      }
      return asli(u, init);
    });
    const { t } = await iklanBaru();
    const a = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/adimages", "act_77/adimages", "act_77/adcreatives", "act_77/ads", "act_77/adcreatives", "act_77/ads"]);
    const creative2 = meta.posts()[4];
    expect(JSON.parse(creative2.body.get("asset_feed_spec") ?? "{}").call_to_action_types).toEqual(["LEARN_MORE"]);
    expect(a).toMatchObject({ status: "disiapkan", meta: { creativeId: "cr1", cta: "LEARN_MORE", adId: "ad1" } });
    expect(a.pesan).toContain("Pelajari Selengkapnya");
  });

  it("galat lain saat membuat iklan tidak memicu pembuatan ulang creative", async () => {
    pasangFetch([{ m: "POST", k: "act_77/ads", res: GALAT_PARAM, status: 400 }, ...RUTE_DASAR]);
    const { t } = await iklanBaru();
    const a = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/adimages", "act_77/adimages", "act_77/adcreatives", "act_77/ads"]);
    expect(a.status).toBe("gagal");
  });

  it("galat izin di creative: pesan menyebut langkah, rincian Meta, dan akses Page yang perlu dibuka", async () => {
    const galat = { error: { message: "Permissions error", code: 200, error_subcode: 1815066, error_user_msg: "Tidak punya izin beriklan untuk Page ini." } };
    pasangFetch([{ m: "POST", k: "act_77/adcreatives", res: galat, status: 400 }, ...RUTE_DASAR]);
    const { t } = await iklanBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a.status).toBe("gagal");
    expect(a.pesan).toContain("Buat creative (Page/Instagram): Meta API: Permissions error (kode 200/1815066). Tidak punya izin beriklan untuk Page ini.");
    expect(a.pesan).toContain("akses Page (Create ads)");
  });

  it("galat izin saat unggah gambar: saran izin ads_management", async () => {
    pasangFetch([{ m: "POST", k: "act_77/adimages", res: { error: { message: "Permissions error", code: 200 } }, status: 400 }, ...RUTE_DASAR]);
    const { t } = await iklanBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a.pesan).toContain("Unggah gambar feed: Meta API: Permissions error (kode 200)");
    expect(a.pesan).toContain("ads_management");
  });

  it("Sheets gagal tepat setelah iklan dibuat: adId tetap tersimpan lewat catatan gagal, coba lagi tanpa iklan ganda", async () => {
    const { t } = await iklanBaru();
    const asli = d.repos.aksi.ubah.bind(d.repos.aksi);
    let sekali = true;
    vi.spyOn(d.repos.aksi, "ubah").mockImplementation(async (id, patch) => {
      if (sekali && patch.meta?.adId && patch.status === undefined) {
        sekali = false;
        throw new Error("Sheets: kuota habis");
      }
      return asli(id, patch);
    });
    const a = await siapkanIklan(d, t.id);
    expect(a).toMatchObject({ status: "gagal", pesan: "Sheets: kuota habis" });
    expect((await d.repos.aksi.getByTugas(t.id))?.meta).toEqual({ hashFeed: "h1", hashStory: "h2", creativeId: "cr1", cta: "DONATE_NOW", adId: "ad1" });
    meta.calls.length = 0;
    const b = await siapkanIklan(d, t.id);
    expect(b.status).toBe("disiapkan");
    expect(pathPost()).toEqual([]);
  });

  it("Sheets gagal tepat setelah creative dibuat: coba lagi tanpa creative ganda", async () => {
    const { t } = await iklanBaru();
    const asli = d.repos.aksi.ubah.bind(d.repos.aksi);
    let sekali = true;
    vi.spyOn(d.repos.aksi, "ubah").mockImplementation(async (id, patch) => {
      if (sekali && patch.meta?.creativeId && !patch.meta.adId && patch.status === undefined) {
        sekali = false;
        throw new Error("Sheets: kuota habis");
      }
      return asli(id, patch);
    });
    expect((await siapkanIklan(d, t.id)).status).toBe("gagal");
    expect((await d.repos.aksi.getByTugas(t.id))?.meta).toEqual({ hashFeed: "h1", hashStory: "h2", creativeId: "cr1", cta: "DONATE_NOW" });
    meta.calls.length = 0;
    expect((await siapkanIklan(d, t.id)).status).toBe("disiapkan");
    expect(pathPost()).toEqual(["act_77/ads"]);
  });

  it("hanya satu ukuran: creative link_data biasa, satu adimages", async () => {
    await d.repos.konten.appendMany([
      {
        id: "knt_9", tugasId: kontenTugas.id, versi: 3, ukuran: "1080x1920", driveFileId: "f_s3", namaFile: "v3-1080x1920-1.png",
        tautanDesain: "", fotoDipakai: [], teksUtama: "U3", judul: "J3", deskripsi: "", cta: "c", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", dibuat: "2026-12-11T00:00:00.000Z",
      },
    ]);
    const t = await tugasMeta("iklan baru");
    await d.repos.aksi.simpanRencana({ tugasId: t.id, programId: "sudan", jenis: "iklan baru", rincian: { ...rincianIklan(), versi: 3 } });
    const a = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/adimages", "act_77/adcreatives", "act_77/ads"]);
    const story = JSON.parse(meta.posts()[1].body.get("object_story_spec") ?? "{}");
    expect(story.link_data.image_hash).toBe("h1");
    expect(a.meta).toEqual({ hashStory: "h1", creativeId: "cr1", cta: "DONATE_NOW", adId: "ad1" });
  });

  it("kunci: diproses 30 detik lalu ditolak tanpa fetch; 200 detik lalu diambil alih", async () => {
    const { t, a } = await iklanBaru({ status: "diproses" });
    d.now = () => new Date(Date.parse(a.diubah) + 30_000);
    await tolak(siapkanIklan(d, t.id), "Sedang diproses, tunggu sebentar");
    expect(meta.fn).not.toHaveBeenCalled();
    d.now = () => new Date(Date.parse(a.diubah) + 200_000);
    expect((await siapkanIklan(d, t.id)).status).toBe("disiapkan");
  });

  it("pemeriksaan ulang: konten kini revisi → aksi gagal, tanpa tulisan ke Meta", async () => {
    const { t } = await iklanBaru();
    await d.repos.tugas.update(kontenTugas.id, { status: "revisi" });
    const a = await siapkanIklan(d, t.id);
    expect(a).toMatchObject({ status: "gagal", pesan: "Konten belum disetujui pemilik" });
    expect(meta.posts()).toHaveLength(0);
    expect(appendLog).toHaveBeenCalledTimes(1);
  });

  it("status salah → AlurTidakBoleh tanpa fetch", async () => {
    const { t: t1 } = await iklanBaru({}, "dikerjakan");
    await expect(siapkanIklan(d, t1.id)).rejects.toBeInstanceOf(AlurTidakBoleh);
    const { t: t2 } = await iklanBaru({ status: "disiapkan", meta: { adId: "ad1" } });
    await expect(siapkanIklan(d, t2.id)).rejects.toBeInstanceOf(AlurTidakBoleh);
    const { t: t3 } = await iklanBaru({ status: "selesai" });
    await expect(siapkanIklan(d, t3.id)).rejects.toBeInstanceOf(AlurTidakBoleh);
    const t4 = await tugasMeta("iklan baru");
    await expect(siapkanIklan(d, t4.id)).rejects.toBeInstanceOf(AlurTidakBoleh); // belum ada aksi
    await tolak(siapkanIklan(d, "tgs_hilang"), "Tugas tidak ditemukan");
    expect(meta.fn).not.toHaveBeenCalled();
    expect(appendLog).not.toHaveBeenCalled();
  });
});

describe("tayangkanIklan", () => {
  const siap = { status: "disiapkan" as const, meta: { hashFeed: "h1", hashStory: "h2", creativeId: "cr1", adId: "ad1" } };

  it("POST <adId> status=ACTIVE; aksi selesai; tugas disetujui dengan catatan", async () => {
    const { t } = await iklanBaru(siap);
    const a = await tayangkanIklan(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("status")])).toEqual([["ad1", "ACTIVE"]]);
    expect(a.status).toBe("selesai");
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("selesai");
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
    const riwayat = await d.repos.riwayat.list({ objekId: [t.id] });
    expect(riwayat.find((r) => r.ke === "disetujui")).toMatchObject({ pelaku: "pemilik", catatan: "Iklan ditayangkan (ID ad1)" });
  });

  it("aksi bukan disiapkan → Siapkan iklan di Meta dulu", async () => {
    const { t } = await iklanBaru();
    await tolak(tayangkanIklan(d, t.id), "Siapkan iklan di Meta dulu");
    const { t: t2 } = await iklanBaru({ status: "gagal", meta: { hashFeed: "h1" } });
    await tolak(tayangkanIklan(d, t2.id), "Siapkan iklan di Meta dulu");
    expect(meta.fn).not.toHaveBeenCalled();
  });

  it("pemeriksaan ulang setelah kunci: konten kini revisi → aksi gagal, tanpa POST ke Meta", async () => {
    const { t } = await iklanBaru(siap);
    await d.repos.tugas.update(kontenTugas.id, { status: "revisi" });
    const a = await tayangkanIklan(d, t.id);
    expect(a).toMatchObject({ status: "gagal", pesan: "Konten belum disetujui pemilik" });
    expect(meta.posts()).toHaveLength(0);
    expect((await d.repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
    expect(appendLog).toHaveBeenCalledTimes(1);
  });

  it("gagal saat ACTIVE → aksi gagal + Log; bisa dicoba lagi karena adId tersimpan", async () => {
    pasangFetch([{ m: "POST", k: "ad1", res: { error: { message: "Ad account disabled", code: 2 } }, status: 400 }, ...RUTE_DASAR]);
    const { t } = await iklanBaru(siap);
    const a = await tayangkanIklan(d, t.id);
    expect(a).toMatchObject({ status: "gagal", pesan: "Meta API: Ad account disabled (kode 2)", meta: siap.meta });
    expect((await d.repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
    expect(appendLog).toHaveBeenCalledTimes(1);
    pasangFetch(RUTE_DASAR);
    expect((await tayangkanIklan(d, t.id)).status).toBe("selesai");
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
  });
});

describe("jalankanAksi", () => {
  async function aksi(jenis: "jeda iklan" | "ubah anggaran", rincian: RincianJeda | RincianAnggaran) {
    const t = await tugasMeta(jenis);
    await d.repos.aksi.simpanRencana({ tugasId: t.id, programId: "sudan", jenis, rincian });
    return t;
  }

  it("jeda: POST <targetId> status=PAUSED; aksi selesai; tugas disetujui; catatan nama target", async () => {
    const t = await aksi("jeda iklan", { level: "ad", targetId: "888", alasan: "CPA tinggi" });
    const a = await jalankanAksi(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("status")])).toEqual([["888", "PAUSED"]]);
    expect(a.status).toBe("selesai");
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
    const riwayat = await d.repos.riwayat.list({ objekId: [t.id] });
    expect(riwayat.find((r) => r.ke === "disetujui")?.catatan).toBe("Dijeda: Iklan A");
  });

  it("jeda dengan nyalakan: POST <targetId> status=ACTIVE; catatan Dinyalakan", async () => {
    const t = await aksi("jeda iklan", { level: "ad", targetId: "888", alasan: "Iklan terbaik", nyalakan: true });
    const a = await jalankanAksi(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("status")])).toEqual([["888", "ACTIVE"]]);
    expect(a).toMatchObject({ status: "selesai", pesan: "Dinyalakan: Iklan A" });
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
    const riwayat = await d.repos.riwayat.list({ objekId: [t.id] });
    expect(riwayat.find((r) => r.ke === "disetujui")?.catatan).toBe("Dinyalakan: Iklan A");
  });

  it("anggaran IDR pada adset dengan kampanye CBO: POST <campaignId> daily_budget, catatan rupiah", async () => {
    const t = await aksi("ubah anggaran", { level: "adset", targetId: "600", anggaranHarianBaru: 75000, alasan: "ROAS bagus" });
    const a = await jalankanAksi(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("daily_budget")])).toEqual([["2", "75000"]]);
    expect(a.status).toBe("selesai");
    // Tempat anggaran yang ditulis disimpan, supaya batas 72 jam perubahan langsung bisa mencocokkan kampanye 2.
    expect(a.meta.tempatAnggaranId).toBe("2");
    expect((await d.repos.aksi.getByTugas(t.id))?.meta.tempatAnggaranId).toBe("2");
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
    const riwayat = await d.repos.riwayat.list({ objekId: [t.id] });
    expect(riwayat.find((r) => r.ke === "disetujui")?.catatan).toBe("Anggaran harian K2: Rp50.000 → Rp75.000");
  });

  it("anggaran USD: nilai Meta dikali 100, catatan memakai kode mata uang", async () => {
    pasangFetch([
      { k: "act_77?fields=currency", res: { currency: "USD" } },
      { k: "/600?fields=name,daily_budget", res: { name: "AS CBO", campaign: { id: "2", name: "K2", daily_budget: "1050" } } },
      ...RUTE_DASAR,
    ]);
    const t = await aksi("ubah anggaran", { level: "adset", targetId: "600", anggaranHarianBaru: 20, alasan: "ROAS bagus" });
    await jalankanAksi(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("daily_budget")])).toEqual([["2", "2000"]]);
    const riwayat = await d.repos.riwayat.list({ objekId: [t.id] });
    expect(riwayat.find((r) => r.ke === "disetujui")?.catatan).toBe("Anggaran harian K2: USD 10,5 → USD 20");
  });

  it("pemeriksaan ulang setelah kunci: target pindah keluar program → aksi gagal, tanpa POST ke Meta", async () => {
    pasangFetch([{ k: "/888?", res: { campaign_id: "99", name: "Iklan A", effective_status: "ACTIVE" } }, ...RUTE_DASAR]);
    const t = await aksi("jeda iklan", { level: "ad", targetId: "888", alasan: "CPA tinggi" });
    const a = await jalankanAksi(d, t.id);
    expect(a).toMatchObject({ status: "gagal", pesan: "Target bukan milik kampanye program ini" });
    expect(meta.posts()).toHaveLength(0);
    expect((await d.repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
    expect(appendLog).toHaveBeenCalledTimes(1);
  });

  it("gagal di Meta → aksi gagal + Log; tugas tetap menunggu", async () => {
    pasangFetch([{ m: "POST", k: "888", res: GALAT_PARAM, status: 400 }, ...RUTE_DASAR]);
    const t = await aksi("jeda iklan", { level: "ad", targetId: "888", alasan: "CPA tinggi" });
    const a = await jalankanAksi(d, t.id);
    expect(a).toMatchObject({ status: "gagal", pesan: "Meta API: Invalid parameter (kode 100)" });
    expect((await d.repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
    expect(appendLog).toHaveBeenCalledTimes(1);
  });

  it("iklan baru tidak lewat jalankanAksi; aksi diarsipkan ditolak", async () => {
    const { t } = await iklanBaru();
    await expect(jalankanAksi(d, t.id)).rejects.toBeInstanceOf(AlurTidakBoleh);
    const t2 = await aksi("jeda iklan", { level: "ad", targetId: "888", alasan: "CPA tinggi" });
    const a2 = await d.repos.aksi.getByTugas(t2.id);
    await d.repos.aksi.ubah(a2!.id, { status: "diarsipkan" });
    await expect(jalankanAksi(d, t2.id)).rejects.toBeInstanceOf(AlurTidakBoleh);
    expect(meta.fn).not.toHaveBeenCalled();
  });

  it("aksi selesai tetapi tugas masih menunggu (Sheets gagal di tengah): hanya tugas disetujui, tanpa tulis ulang ke Meta", async () => {
    const t = await aksi("jeda iklan", { level: "ad", targetId: "888", alasan: "CPA tinggi" });
    const a = await d.repos.aksi.getByTugas(t.id);
    await d.repos.aksi.ubah(a!.id, { status: "selesai", pesan: "Dijeda: Iklan A" });
    expect((await jalankanAksi(d, t.id)).status).toBe("selesai");
    expect(meta.fn).not.toHaveBeenCalled();
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
    const riwayat = await d.repos.riwayat.list({ objekId: [t.id] });
    expect(riwayat.find((r) => r.ke === "disetujui")?.catatan).toBe("Dijeda: Iklan A");
  });
});

describe("arsipkanBilaPerlu", () => {
  it("aksi disiapkan: POST <adId> status=ARCHIVED, aksi diarsipkan", async () => {
    const { t } = await iklanBaru({ status: "disiapkan", meta: { creativeId: "cr1", adId: "ad1" } });
    await arsipkanBilaPerlu(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("status")])).toEqual([["ad1", "ARCHIVED"]]);
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
  });

  it("aksi gagal yang sudah punya adId (gagal tayang) juga diarsipkan", async () => {
    const { t } = await iklanBaru({ status: "gagal", meta: { creativeId: "cr1", adId: "ad1" } });
    await arsipkanBilaPerlu(d, t.id);
    expect(pathPost()).toEqual(["ad1"]);
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
  });

  it("iklan sudah tidak ada di Meta (kode 100, subkode 33) dianggap terarsip", async () => {
    pasangFetch([
      { m: "POST", k: "ad1", res: { error: { message: "Object does not exist", code: 100, error_subcode: 33 } }, status: 400 },
    ]);
    const { t } = await iklanBaru({ status: "disiapkan", meta: { adId: "ad1" } });
    await arsipkanBilaPerlu(d, t.id);
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
  });

  it("kode 100 tanpa subkode 33 adalah galat nyata: dilempar dan aksi tidak berubah", async () => {
    pasangFetch([{ m: "POST", k: "ad1", res: GALAT_PARAM, status: 400 }]);
    const { t } = await iklanBaru({ status: "disiapkan", meta: { adId: "ad1" } });
    await expect(arsipkanBilaPerlu(d, t.id)).rejects.toThrow("Meta API: Invalid parameter");
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("disiapkan");
    pasangFetch([{ m: "POST", k: "ad1", res: { error: { message: "Lain", code: 100, error_subcode: 1487 } }, status: 400 }]);
    await expect(arsipkanBilaPerlu(d, t.id)).rejects.toThrow("Meta API: Lain");
  });

  it("kunci basi tanpa adId: aksi diarsipkan tanpa panggilan Meta", async () => {
    const { t, a } = await iklanBaru({ status: "diproses" });
    d.now = () => new Date(Date.parse(a.diubah) + 200_000);
    await arsipkanBilaPerlu(d, t.id);
    expect(meta.fn).not.toHaveBeenCalled();
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
  });

  it("kunci basi dengan adId: iklan diarsipkan di Meta", async () => {
    const { t, a } = await iklanBaru({ status: "diproses", meta: { creativeId: "cr1", adId: "ad1" } });
    d.now = () => new Date(Date.parse(a.diubah) + 200_000);
    await arsipkanBilaPerlu(d, t.id);
    expect(pathPost()).toEqual(["ad1"]);
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
  });

  it("galat lain dilempar dan aksi tidak berubah", async () => {
    pasangFetch([{ m: "POST", k: "ad1", res: { error: { message: "Permissions error", code: 200 } }, status: 400 }]);
    const { t } = await iklanBaru({ status: "disiapkan", meta: { adId: "ad1" } });
    await expect(arsipkanBilaPerlu(d, t.id)).rejects.toThrow("Meta API: Permissions error");
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("disiapkan");
  });

  it("aksi lain (rencana, gagal tanpa adId, selesai, tanpa aksi, jeda): tidak ada panggilan", async () => {
    const { t: t1 } = await iklanBaru();
    const { t: t2 } = await iklanBaru({ status: "gagal", meta: { hashFeed: "h1" } });
    const { t: t3 } = await iklanBaru({ status: "selesai", meta: { adId: "ad1" } });
    const t4 = await tugasMeta("iklan baru");
    for (const t of [t1, t2, t3, t4]) await arsipkanBilaPerlu(d, t.id);
    expect(meta.fn).not.toHaveBeenCalled();
    expect((await d.repos.aksi.getByTugas(t1.id))?.status).toBe("rencana");
  });

  it("sedang diproses → AlurTidakBoleh, tanpa panggilan", async () => {
    const { t, a } = await iklanBaru({ status: "diproses", meta: { adId: "ad1" } });
    d.now = () => new Date(Date.parse(a.diubah) + 10_000);
    await tolak(arsipkanBilaPerlu(d, t.id), "Sedang diproses, tunggu sebentar");
    expect(meta.fn).not.toHaveBeenCalled();
  });
});

describe("iklan baru dengan ad set baru", () => {
  const ACUAN = {
    name: "Broad 25-65",
    campaign_id: "2",
    campaign: { id: "2", name: "K2", objective: "OUTCOME_SALES" },
    optimization_goal: "OFFSITE_CONVERSIONS",
    billing_event: "IMPRESSIONS",
    bid_strategy: "LOWEST_COST_WITHOUT_CAP",
    promoted_object: { pixel_id: "px", custom_event_type: "PURCHASE" },
    targeting: { geo_locations: { countries: ["ID"] }, age_min: 25, age_max: 65 },
  };
  const RUTE: Rute[] = [
    { k: "/700?fields=name,campaign_id", res: ACUAN },
    { m: "POST", k: "act_77/adsets", res: { id: "as9" } },
    { m: "POST", k: "as9", res: { success: true } },
    ...RUTE_DASAR,
  ];
  const rincian = (): RincianIklanBaru => ({
    ...rincianIklan(),
    adsetId: "",
    adsetBaru: {
      kampanyeId: "2", acuanAdsetId: "700", nama: "Sudan · Perempuan 35–54", umurMin: 35, umurMaks: 54,
      gender: "wanita", penempatan: "instagram", anggaranHarian: 75000, alasan: "CPR perempuan 35–54 terendah",
    },
  });
  async function aksiBaru(patch: Partial<Pick<AksiMeta, "meta" | "status" | "pesan">> = {}) {
    const t = await tugasMeta("iklan baru");
    let a = await d.repos.aksi.simpanRencana({ tugasId: t.id, programId: "sudan", jenis: "iklan baru", rincian: rincian() });
    if (Object.keys(patch).length > 0) a = (await d.repos.aksi.ubah(a.id, patch)) as AksiMeta;
    return { t, a };
  }
  beforeEach(() => pasangFetch(RUTE));

  it("siapkan: ad set baru PAUSED dari acuan, lalu iklan PAUSED di ad set itu", async () => {
    const { t } = await aksiBaru();
    const a = await siapkanIklan(d, t.id);
    expect(pathPost()).toEqual(["act_77/adimages", "act_77/adimages", "act_77/adcreatives", "act_77/adsets", "act_77/ads"]);
    const adset = meta.posts()[3].body;
    expect(adset.get("status")).toBe("PAUSED");
    expect(adset.get("campaign_id")).toBe("2");
    expect(adset.get("name")).toBe("Sudan · Perempuan 35–54");
    expect(adset.get("daily_budget")).toBe("75000");
    expect(adset.get("optimization_goal")).toBe("OFFSITE_CONVERSIONS");
    expect(JSON.parse(adset.get("promoted_object") ?? "{}")).toEqual({ pixel_id: "px", custom_event_type: "PURCHASE" });
    expect(JSON.parse(adset.get("targeting") ?? "{}")).toEqual({
      geo_locations: { countries: ["ID"] },
      age_min: 35,
      age_max: 54,
      genders: [2],
      publisher_platforms: ["instagram"],
      targeting_automation: { advantage_audience: 0 },
    });
    expect(meta.posts()[4].body.get("adset_id")).toBe("as9");
    expect(a).toMatchObject({ status: "disiapkan", meta: { creativeId: "cr1", adsetBaruId: "as9", adId: "ad1" } });
  });

  it("gagal membuat iklan: ad set baru tersimpan, coba lagi tanpa ad set ganda", async () => {
    pasangFetch([{ m: "POST", k: "act_77/ads", res: { error: { message: "Service temporarily unavailable", code: 2 } }, status: 400 }, ...RUTE]);
    const { t } = await aksiBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a).toMatchObject({ status: "gagal", meta: { adsetBaruId: "as9" } });
    expect(a.pesan).toContain("Buat iklan di ad set: Meta API: Service temporarily unavailable");
    pasangFetch(RUTE);
    expect(await siapkanIklan(d, t.id)).toMatchObject({ status: "disiapkan", meta: { adsetBaruId: "as9", adId: "ad1" } });
    expect(pathPost()).toEqual(["act_77/ads"]);
  });

  it("galat saat membuat ad set diberi nama langkahnya", async () => {
    pasangFetch([{ m: "POST", k: "act_77/adsets", res: { error: { message: "Invalid parameter", code: 100 } }, status: 400 }, ...RUTE]);
    const { t } = await aksiBaru();
    const a = await siapkanIklan(d, t.id);
    expect(a.pesan).toBe("Buat ad set baru: Meta API: Invalid parameter (kode 100)");
    expect(a.meta.adsetBaruId).toBeUndefined();
    expect(pathPost()).not.toContain("act_77/ads");
  });

  it("tayangkan: ad set baru ACTIVE dulu, lalu iklan", async () => {
    const { t } = await aksiBaru({ status: "disiapkan", meta: { creativeId: "cr1", adsetBaruId: "as9", adId: "ad1" } });
    const a = await tayangkanIklan(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("status")])).toEqual([
      ["as9", "ACTIVE"],
      ["ad1", "ACTIVE"],
    ]);
    expect(a).toMatchObject({ status: "selesai", pesan: "Ad set baru dan iklan ditayangkan (ad set ID as9, iklan ID ad1)" });
  });

  it("tayangkan tanpa ad set baru tersimpan ditolak", async () => {
    const { t } = await aksiBaru({ status: "disiapkan", meta: { creativeId: "cr1", adId: "ad1" } });
    await tolak(tayangkanIklan(d, t.id), "Siapkan iklan di Meta dulu");
  });

  it("arsip: iklan lalu ad set baru diarsipkan; ad set baru tanpa iklan juga", async () => {
    const { t } = await aksiBaru({ status: "disiapkan", meta: { creativeId: "cr1", adsetBaruId: "as9", adId: "ad1" } });
    await arsipkanBilaPerlu(d, t.id);
    expect(meta.posts().map((c) => [c.path, c.body.get("status")])).toEqual([
      ["ad1", "ARCHIVED"],
      ["as9", "ARCHIVED"],
    ]);
    expect((await d.repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");

    pasangFetch(RUTE);
    const { t: t2 } = await aksiBaru({ status: "gagal", meta: { creativeId: "cr1", adsetBaruId: "as9" } });
    await arsipkanBilaPerlu(d, t2.id);
    expect(pathPost()).toEqual(["as9"]);
    expect((await d.repos.aksi.getByTugas(t2.id))?.status).toBe("diarsipkan");
  });
});

describe("jalankanAksi ubah target", () => {
  const TARGETING = {
    geo_locations: { countries: ["ID"] },
    age_min: 25,
    age_max: 65,
    publisher_platforms: ["facebook", "instagram", "audience_network"],
    targeting_automation: { advantage_audience: 1 },
  };
  beforeEach(() =>
    pasangFetch([
      { k: "/610?fields=name,effective_status,campaign_id,targeting", res: { name: "Broad 25-65", effective_status: "ACTIVE", campaign_id: "2", targeting: TARGETING } },
      { m: "POST", k: "610", res: { success: true } },
      ...RUTE_DASAR,
    ]),
  );
  async function aksiTarget(r: RincianTarget) {
    const t = await tugasMeta("ubah target");
    await d.repos.aksi.simpanRencana({ tugasId: t.id, programId: "sudan", jenis: "ubah target", rincian: r });
    return t;
  }

  it("POST targeting gabungan; catatan hanya bagian yang berubah; tugas disetujui", async () => {
    const t = await aksiTarget({ adsetId: "610", target: { umurMaks: 44, penempatan: ["facebook_reels", "instagram_feed"] }, alasan: "x" });
    const a = await jalankanAksi(d, t.id);
    const [post] = meta.posts();
    expect(post.path).toBe("610");
    expect(JSON.parse(post.body.get("targeting") ?? "{}")).toEqual({
      geo_locations: { countries: ["ID"] },
      age_min: 25,
      age_max: 44,
      targeting_automation: { advantage_audience: 0 },
      publisher_platforms: ["facebook", "instagram"],
      facebook_positions: ["facebook_reels"],
      instagram_positions: ["stream"],
    });
    expect(a).toMatchObject({
      status: "selesai",
      pesan: "Target Broad 25-65: umur 25–65+ → 25–44; penempatan Facebook (semua posisi), Instagram (semua posisi), Audience Network → Facebook Reels, Instagram Feed",
    });
    expect((await d.repos.tugas.get(t.id))?.status).toBe("disetujui");
  });

  it("gagal di Meta → aksi gagal, tugas tetap menunggu", async () => {
    pasangFetch([
      { k: "/610?fields=name,effective_status,campaign_id,targeting", res: { name: "B", campaign_id: "2", targeting: TARGETING } },
      { m: "POST", k: "610", res: { error: { message: "Invalid parameter", code: 100 } }, status: 400 },
      ...RUTE_DASAR,
    ]);
    const t = await aksiTarget({ adsetId: "610", target: { gender: "pria" }, alasan: "x" });
    expect(await jalankanAksi(d, t.id)).toMatchObject({ status: "gagal", pesan: "Meta API: Invalid parameter (kode 100)" });
    expect((await d.repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
  });
});
