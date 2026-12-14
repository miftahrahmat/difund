import * as types from "../../../src/lib/aksi/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AksiDitolak, validasiAksi, type DepsValidasi } from "../../../src/lib/aksi/validasi";
import type { AdsetBaru, RincianKampanyeBaru, RincianAnggaran, RincianIklanBaru, RincianJeda, RincianTarget } from "../../../src/lib/aksi/types";
import type { Program } from "../../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { KontenRepo } from "../../../src/lib/konten/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { TugasRepo } from "../../../src/lib/tugas/repo";
import type { JenisTugas, Tugas, TugasStatus } from "../../../src/lib/tugas/types";

vi.mock("../../../src/lib/aksi/types", async (orig) => {
  const asli = await orig<typeof import("../../../src/lib/aksi/types")>();
  return { ...asli, materiIklan: vi.fn(asli.materiIklan) };
});

const CFG = "cfg";
const saved = { ...process.env };

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "", urlTujuan: "", agenUbahLangsung: false,
};

type Rute = [string, unknown, number?];
function routed(routes: Rute[]) {
  return vi.fn(async (u: unknown, init?: RequestInit) => {
    const url = decodeURIComponent(String(u));
    const r = routes.find(([k]) => url.includes(k));
    if (!r) throw new Error(`tak terduga: ${url} ${init?.method ?? "GET"}`);
    return new Response(JSON.stringify(r[1]), { status: r[2] ?? 200 });
  });
}

const RUTE: Rute[] = [
  ["/610?fields=name,effective_status,campaign_id,targeting", { name: "Broad", campaign_id: "2", targeting: { age_min: 25, age_max: 65 } }],
  ["/611?fields=name,effective_status,campaign_id,targeting", { name: "Lain", campaign_id: "9", targeting: {} }],
  ["/600?fields=name,campaign_id", { name: "Broad", campaign_id: "2", campaign: { id: "2", name: "K2", objective: "OUTCOME_SALES", daily_budget: "50000" }, targeting: { geo_locations: { countries: ["ID"] } } }],
  ["/601?fields=name,campaign_id", { name: "Broad K1", campaign_id: "1", campaign: { id: "1", name: "K1", objective: "OUTCOME_SALES" }, targeting: { geo_locations: { countries: ["ID"] } } }],
  ["/602?fields=name,campaign_id", { error: { message: "Unsupported get request", code: 100 } }, 400],
  ["/555?", { campaign_id: "1", is_dynamic_creative: false, name: "AS 1", effective_status: "ACTIVE" }],
  ["/556?", { campaign_id: "9", is_dynamic_creative: false, name: "AS lain", effective_status: "ACTIVE" }],
  ["/557?", { campaign_id: "2", is_dynamic_creative: true, name: "AS dinamis", effective_status: "ACTIVE" }],
  ["/404?", { error: { message: "Unsupported get request", code: 100 } }, 400],
  ["/500?", { error: { message: "Service temporarily unavailable", code: 2 } }, 400],
  ["/888?", { campaign_id: "2", name: "Iklan A", effective_status: "ACTIVE" }],
  ["/889?", { campaign_id: "9", name: "Iklan lain", effective_status: "ACTIVE" }],
  ["/558?", { is_dynamic_creative: false, name: "AS tanpa kampanye", effective_status: "ACTIVE" }],
  ["/890?", { name: "Iklan tanpa kampanye", effective_status: "ACTIVE" }],
  ["/560?fields=campaign_id", { campaign_id: "2", name: "Ad", effective_status: "ACTIVE" }],
  ["/560?fields=name,daily_budget", { error: { message: "Tried accessing nonexisting field (daily_budget)", code: 100 } }, 400],
  ["/603?fields=name,campaign_id", { name: "Broad", campaign_id: "1", campaign: { id: "1", name: "K1", objective: "OUTCOME_TRAFFIC" } }],
  ["/604?fields=name,campaign_id", { name: "Luar", campaign_id: "9", campaign: { id: "9", name: "K9", objective: "OUTCOME_SALES" } }],
  ["ids=1,2", {
    "1": { id: "1", name: "K1", effective_status: "ACTIVE", objective: "OUTCOME_SALES", daily_budget: "350000" },
    "2": { id: "2", name: "K2", effective_status: "PAUSED", objective: "OUTCOME_SALES", daily_budget: "900000" },
  }],
  ["1/adsets", { data: [] }],
  ["2/adsets", { data: [] }],
  ["act_77?fields=currency", { currency: "IDR" }],
  ["/1?fields=name,daily_budget", { name: "K1", lifetime_budget: "1000000" }],
  ["/1?fields=id,name", { id: "1", name: "K1", effective_status: "ACTIVE" }],
  ["/2?fields=name,daily_budget", { name: "K2", daily_budget: "50000" }],
  ["/2?fields=id,name", { id: "2", name: "K2", effective_status: "ACTIVE" }],
];

let gw: FakeSheetsGateway;
let d: DepsValidasi;
let fetchMock: ReturnType<typeof routed>;
let kontenTugas: Tugas;

const tugasMeta = (jenis: JenisTugas, programId = "sudan"): Tugas => ({
  id: "tgs_meta", keputusanId: "k", indukId: "", programId, jenis, peran: "pengelola iklan", judul: "J", isi: "",
  status: "dikerjakan", hasil: "", catatanPemilik: "", dibuat: "", diubah: "",
});

async function buatKontenTugas(status: TugasStatus = "disetujui", programId = "sudan") {
  const [t] = await d.tugas.createMany([
    { keputusanId: "k", indukId: "", programId, jenis: "konten gambar", peran: "desainer", judul: "G", isi: "", status },
  ]);
  await d.konten.appendMany([
    {
      id: "knt_1", tugasId: t.id, versi: 2, ukuran: "1080x1080", driveFileId: "f", namaFile: "v2-1080x1080-1.png",
      tautanDesain: "", fotoDipakai: [], teksUtama: "t", judul: "j", deskripsi: "", cta: "c", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", dibuat: "2026-12-10T00:00:00.000Z",
    },
  ]);
  return t;
}

beforeEach(async () => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  fetchMock = routed(RUTE);
  d = {
    konten: new KontenRepo(gw, CFG),
    tugas: new TugasRepo(gw, CFG),
    config: {
      listKampanye: vi.fn(async (pid?: string) =>
        pid === "sudan"
          ? [{ programId: "sudan", metaCampaignId: "1", nama: "K1" }, { programId: "sudan", metaCampaignId: "2", nama: "K2" }]
          : [],
      ),
    } as never,
    fetchImpl: fetchMock as unknown as typeof fetch,
    sisaBudget: vi.fn(async () => 20_000_000),
  };
  kontenTugas = await buatKontenTugas();
});
afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

const iklan = (o: Partial<RincianIklanBaru> = {}): RincianIklanBaru => ({
  kontenTugasId: kontenTugas.id, versi: 2, adsetId: "555", namaIklan: "Iklan v2", urlTujuan: "", cta: "DONATE_NOW", ...o,
});
const tolak = (p: Promise<unknown>, pesan: string) => expect(p).rejects.toThrow(new AksiDitolak(pesan));
const semuaGet = () =>
  fetchMock.mock.calls.every(([, init]) => (init as RequestInit | undefined)?.method === undefined || init?.method === "GET");

describe("validasiAksi iklan baru", () => {
  it("sah: urlTujuan kosong diisi halaman program, hanya GET ke Meta", async () => {
    const r = await validasiAksi(d, tugasMeta("iklan baru"), program, iklan());
    expect(r).toEqual(iklan({ urlTujuan: "https://www.amalsholeh.com/sudan-bantu" }));
    expect(fetchMock).toHaveBeenCalled();
    expect(semuaGet()).toBe(true);
  });
  it("urlTujuan kosong diisi url_tujuan program bila ada; host program dan amalsholeh.com diizinkan", async () => {
    const p = { ...program, urlTujuan: "https://donasi.mitra.org/sudan" };
    expect((await validasiAksi(d, tugasMeta("iklan baru"), p, iklan())) as RincianIklanBaru).toMatchObject({
      urlTujuan: "https://donasi.mitra.org/sudan",
    });
    for (const u of ["https://donasi.mitra.org/lain", "https://amalsholeh.com/a", "https://www.amalsholeh.com/b?utm=1"]) {
      expect(((await validasiAksi(d, tugasMeta("iklan baru"), p, iklan({ urlTujuan: u }))) as RincianIklanBaru).urlTujuan).toBe(u);
    }
  });
  it("urlTujuan di host lain ditolak", async () => {
    const pesan = "URL tujuan harus di amalsholeh.com atau URL tujuan program";
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ urlTujuan: "https://evil.com/x" })), pesan);
    await tolak(
      validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ urlTujuan: "https://amalsholeh.com.evil.com/x" })),
      pesan,
    );
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ urlTujuan: "http://www.amalsholeh.com/x" })), pesan);
  });
  it("tugas konten tidak ada atau programId beda", async () => {
    const pesan = "Tugas konten tidak ditemukan di program ini";
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ kontenTugasId: "tgs_hilang" })), pesan);
    const lain = await buatKontenTugas("disetujui", "gaza");
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ kontenTugasId: lain.id })), pesan);
  });
  it("konten belum disetujui", async () => {
    const t = await buatKontenTugas("revisi");
    await tolak(
      validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ kontenTugasId: t.id })),
      "Konten belum disetujui pemilik",
    );
  });
  it("versi tidak ada", async () => {
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ versi: 3 })), "Versi konten tidak ditemukan");
  });
  it("versi bukan yang terbaru (bukan yang disetujui pemilik)", async () => {
    await d.konten.appendMany([
      {
        id: "knt_0", tugasId: kontenTugas.id, versi: 1, ukuran: "1080x1080", driveFileId: "f0", namaFile: "v1-1080x1080-1.png",
        tautanDesain: "", fotoDipakai: [], teksUtama: "t", judul: "j", deskripsi: "", cta: "c", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", dibuat: "2026-12-09T00:00:00.000Z",
      },
    ]);
    await tolak(
      validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ versi: 1 })),
      "Versi konten bukan versi yang disetujui pemilik (versi terbaru: 2)",
    );
  });
  it("program tanpa metaPageId", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("iklan baru"), { ...program, metaPageId: "" }, iklan()),
      "Isi ID Page Facebook program di Pengaturan dulu",
    );
  });
  it("ad set di kampanye lain atau tidak ada", async () => {
    const pesan = "Ad set bukan milik kampanye program ini";
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ adsetId: "556" })), pesan);
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ adsetId: "404" })), pesan);
  });
  it("ad set dynamic creative", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ adsetId: "557" })),
      "Ad set memakai dynamic creative; pilih ad set lain",
    );
  });
  it("galat Meta lain diteruskan apa adanya (bukan AksiDitolak)", async () => {
    const p = validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ adsetId: "500" }));
    await expect(p).rejects.toThrow("Meta API: Service temporarily unavailable");
    await expect(p).rejects.not.toBeInstanceOf(AksiDitolak);
  });
});

describe("validasiAksi iklan baru dengan ad set baru", () => {
  const baru = (o: Partial<AdsetBaru> = {}): RincianIklanBaru =>
    iklan({
      adsetId: "",
      adsetBaru: {
        kampanyeId: "2", acuanAdsetId: "600", nama: "Sudan · Perempuan 35–54", umurMin: 35, umurMaks: 54,
        gender: "wanita", penempatan: "otomatis", anggaranHarian: null, alasan: "a", ...o,
      },
    });
  it("sah: kampanye milik program, acuan di kampanye itu, anggaran kampanye; hanya GET", async () => {
    const r = await validasiAksi(d, tugasMeta("iklan baru"), program, baru());
    expect(r).toMatchObject({ adsetId: "", urlTujuan: "https://www.amalsholeh.com/sudan-bantu" });
    expect(semuaGet()).toBe(true);
  });
  it("kampanye anggaran per ad set wajib anggaranHarian", async () => {
    await expect(
      validasiAksi(d, tugasMeta("iklan baru"), program, baru({ kampanyeId: "1", acuanAdsetId: "601", anggaranHarian: 50000 })),
    ).resolves.toBeTruthy();
    await tolak(
      validasiAksi(d, tugasMeta("iklan baru"), program, baru({ kampanyeId: "1", acuanAdsetId: "601" })),
      "Kampanye ini memakai anggaran per ad set: isi anggaranHarian ad set baru",
    );
  });
  it("kampanye beranggaran kampanye menolak anggaranHarian", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("iklan baru"), program, baru({ anggaranHarian: 50000 })),
      "Kampanye ini memakai anggaran kampanye: kosongkan anggaranHarian ad set baru",
    );
  });
  it("kampanye di luar program ditolak tanpa membaca Meta", async () => {
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, baru({ kampanyeId: "9" })), "Kampanye bukan milik program ini");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("acuan di kampanye lain atau tidak terbaca ditolak", async () => {
    const pesan = "Ad set acuan harus berada di kampanye yang sama";
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, baru({ acuanAdsetId: "601" })), pesan);
    await tolak(validasiAksi(d, tugasMeta("iklan baru"), program, baru({ acuanAdsetId: "602" })), pesan);
  });
});

describe("validasiAksi ubah target", () => {
  const r = (o: Partial<RincianTarget> = {}): RincianTarget => ({ adsetId: "610", target: { umurMaks: 44 }, alasan: "a", ...o });
  it("sah: ad set milik program; hanya GET", async () => {
    expect(await validasiAksi(d, tugasMeta("ubah target"), program, r())).toEqual(r());
    expect(semuaGet()).toBe(true);
  });
  it("ad set di luar program atau tidak terbaca ditolak", async () => {
    await tolak(validasiAksi(d, tugasMeta("ubah target"), program, r({ adsetId: "611" })), "Ad set bukan milik kampanye program ini");
    await tolak(validasiAksi(d, tugasMeta("ubah target"), program, r({ adsetId: "404" })), "Ad set bukan milik kampanye program ini");
  });
  it("umur minimal baru melebihi umur maksimal ad set ditolak", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("ubah target"), program, r({ target: { umurMaks: 24 } })),
      "Umur minimal tidak boleh lebih dari umur maksimal ad set",
    );
  });
});

describe("validasiAksi jeda iklan dan ubah anggaran", () => {
  const jeda = (o: Partial<RincianJeda> = {}): RincianJeda => ({ level: "ad", targetId: "888", alasan: "x", ...o });
  const ang = (o: Partial<RincianAnggaran> = {}): RincianAnggaran => ({
    level: "campaign", targetId: "2", anggaranHarianBaru: 75000, alasan: "x", ...o,
  });
  const PESAN = "Target bukan milik kampanye program ini";

  it("jeda sah untuk ad, adset, campaign", async () => {
    expect(await validasiAksi(d, tugasMeta("jeda iklan"), program, jeda())).toEqual(jeda());
    expect(await validasiAksi(d, tugasMeta("jeda iklan"), program, jeda({ level: "adset", targetId: "555" }))).toBeTruthy();
    expect(await validasiAksi(d, tugasMeta("jeda iklan"), program, jeda({ level: "campaign", targetId: "1" }))).toBeTruthy();
    expect(semuaGet()).toBe(true);
  });
  it("jeda target di luar kampanye program", async () => {
    await tolak(validasiAksi(d, tugasMeta("jeda iklan"), program, jeda({ targetId: "889" })), PESAN);
    await tolak(validasiAksi(d, tugasMeta("jeda iklan"), program, jeda({ level: "adset", targetId: "556" })), PESAN);
    await tolak(validasiAksi(d, tugasMeta("jeda iklan"), program, jeda({ targetId: "404" })), PESAN);
  });
  it("anggaran sah", async () => {
    expect(await validasiAksi(d, tugasMeta("ubah anggaran"), program, ang())).toEqual(ang());
    expect(semuaGet()).toBe(true);
  });
  it("anggaran target di luar kampanye program", async () => {
    await tolak(validasiAksi(d, tugasMeta("ubah anggaran"), program, ang({ level: "adset", targetId: "556" })), PESAN);
  });
  it("AnggaranTidakDidukung diteruskan sebagai AksiDitolak dengan pesan sama", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("ubah anggaran"), program, ang({ targetId: "1" })),
      "Anggaran total (lifetime) tidak bisa diubah dari Difund. Ubah di Ads Manager.",
    );
  });
});

describe("validasiAksi pengerasan", () => {
  const PESAN = "Target bukan milik kampanye program ini";
  it("baris Kampanye kosong tidak pernah cocok dengan campaign_id yang hilang", async () => {
    d.config = {
      listKampanye: vi.fn(async () => [
        { programId: "sudan", metaCampaignId: "", nama: "" },
        { programId: "sudan", metaCampaignId: " ", nama: "" },
        { programId: "sudan", metaCampaignId: "1", nama: "K1" },
      ]),
    } as never;
    await tolak(
      validasiAksi(d, tugasMeta("iklan baru"), program, iklan({ adsetId: "558" })),
      "Ad set bukan milik kampanye program ini",
    );
    await tolak(validasiAksi(d, tugasMeta("jeda iklan"), program, { level: "ad", targetId: "890", alasan: "x" }), PESAN);
    await tolak(
      validasiAksi(d, tugasMeta("ubah anggaran"), program, {
        level: "adset", targetId: "558", anggaranHarianBaru: 1000, alasan: "x",
      }),
      PESAN,
    );
  });
  it("kode 100 saat membaca tempat anggaran → AksiDitolak target bukan milik", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("ubah anggaran"), program, {
        level: "adset", targetId: "560", anggaranHarianBaru: 1000, alasan: "x",
      }),
      PESAN,
    );
  });
});

describe("validasiAksi jenis", () => {
  it("tugas bukan Meta", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("copy"), program, { level: "ad", targetId: "888", alasan: "x" }),
      "Tugas ini bukan tugas Meta",
    );
  });
  it("jenis aksi harus sama dengan jenis tugas", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("jeda iklan"), program, { level: "campaign", targetId: "2", anggaranHarianBaru: 1, alasan: "x" }),
      "Jenis aksi harus sama dengan jenis tugas (jeda iklan)",
    );
    await tolak(validasiAksi(d, tugasMeta("ubah anggaran"), program, iklan()), "Jenis aksi harus sama dengan jenis tugas (ubah anggaran)");
  });
  it("program lain dari tugas ditolak", async () => {
    await tolak(
      validasiAksi(d, tugasMeta("jeda iklan", "gaza"), program, { level: "ad", targetId: "888", alasan: "x" }),
      "Program aksi tidak sama dengan program tugas",
    );
  });
});

describe("validasiAksi kampanye baru", () => {
  const rencana = (o: Partial<RincianKampanyeBaru["kampanye"]> = {}): RincianKampanyeBaru => ({
    kampanye: { nama: "Sudan Des", anggaranHarian: 300000, acuanAdsetId: "601", alasan: "a", ...o },
    adset: [{ nama: "A", umurMin: 25, umurMaks: 65, gender: "semua", penempatan: "otomatis" }],
    iklan: [
      { kontenTugasId: kontenTugas.id, versi: 2, namaIklan: "I1", cta: "LEARN_MORE" },
      { kontenTugasId: kontenTugas.id, versi: 2, namaIklan: "I2", cta: "LEARN_MORE" },
    ],
    urlTujuan: "",
  });
  const jalan = (r = rencana(), p = program) => validasiAksi(d, tugasMeta("kampanye baru"), p, r);

  it("sah: URL tujuan diisi halaman program, hanya GET ke Meta", async () => {
    const r = await jalan();
    expect(r).toEqual({ ...rencana(), urlTujuan: "https://www.amalsholeh.com/sudan-bantu" });
    expect(semuaGet()).toBe(true);
  });
  it("menolak acuan dari kampanye bukan milik program", async () => {
    await tolak(jalan(rencana({ acuanAdsetId: "604" })), "Ad set acuan bukan milik program ini");
  });
  it("menolak acuan dari kampanye non-Sales", async () => {
    await tolak(jalan(rencana({ acuanAdsetId: "603" })), "Ad set acuan harus dari kampanye Sales (OUTCOME_SALES)");
  });
  it("menolak konten belum disetujui, versi lama, atau bukan tugas konten gambar", async () => {
    const belum = await buatKontenTugas("menunggu persetujuan");
    const r = rencana();
    r.iklan[1] = { ...r.iklan[1], kontenTugasId: belum.id };
    await tolak(jalan(r), "Konten belum disetujui pemilik");
    const lama = rencana();
    lama.iklan[0] = { ...lama.iklan[0], versi: 1 };
    await tolak(jalan(lama), "Versi konten tidak ditemukan");
    const lain = rencana();
    lain.iklan[0] = { ...lain.iklan[0], kontenTugasId: "tidak_ada" };
    await tolak(jalan(lain), "Tugas konten tidak ditemukan di program ini");
  });
  it("menolak konten video dengan pesan khusus", async () => {
    // Belum ada jenis tugas video: cabang "video" dipancing lewat materiIklan.
    vi.mocked(types.materiIklan).mockReturnValueOnce("video");
    await tolak(jalan(), "Konten video belum didukung");
  });
  it("menolak tanpa Page atau URL di luar izin", async () => {
    await tolak(jalan(rencana(), { ...program, metaPageId: "" }), "Isi ID Page Facebook program di Pengaturan dulu");
    await tolak(jalan({ ...rencana(), urlTujuan: "https://evil.example/x" }), "URL tujuan harus di amalsholeh.com atau URL tujuan program");
  });
  it("menolak bila budget program belum diisi", async () => {
    d.sisaBudget = vi.fn(async () => null);
    await tolak(jalan(), "Isi budget iklan program dulu");
  });
  it("menolak bila (aktif + baru) × 14 > sisa; pesan menyebut angka", async () => {
    d.sisaBudget = vi.fn(async () => 9_000_000);
    // aktif Rp350.000 (K1; K2 PAUSED tak dihitung), baru Rp300.000, sisa Rp9.000.000 → 650.000×14 = 9.100.000
    await tolak(
      jalan(),
      "Anggaran melewati sisa budget program: (Rp350.000 aktif + Rp300.000 baru) × 14 hari = Rp9.100.000, sisa Rp9.000.000",
    );
  });
  it("tepat di plafon diterima", async () => {
    d.sisaBudget = vi.fn(async () => 9_100_000);
    await expect(jalan()).resolves.toBeTruthy();
  });
});
