import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));
vi.mock("../../src/lib/program/budget", () => ({ sisaBudgetDari: vi.fn() }));

import { GET, POST } from "../../src/app/api/agen/program/[id]/perubahan/route";
import { AksiRepo } from "../../src/lib/aksi/repo";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { PerubahanRepo } from "../../src/lib/perubahan/repo";
import { sisaBudgetDari } from "../../src/lib/program/budget";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";

const TOKEN = "t".repeat(40);
const CFG = "cfg";
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (id: string, body: unknown, t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/program/${id}/perubahan`, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: t ? { authorization: `Bearer ${t}` } : {},
  });
const get = (id: string, q = "", t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/program/${id}/perubahan${q}`, { headers: t ? { authorization: `Bearer ${t}` } : {} });

const program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: 50_000_000, tanggalMulaiIklan: "2026-12-01", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "",
  urlTujuan: "", agenUbahLangsung: true,
};

type Rute = [string, string, unknown, number?];
const RUTE: Rute[] = [
  ["GET", "/701?fields=campaign_id,adset_id,name,effective_status", { campaign_id: "1", adset_id: "801", name: "Iklan A", effective_status: "ACTIVE" }],
  ["GET", "/703?fields=campaign_id,adset_id,name,effective_status", { campaign_id: "1", adset_id: "801", name: "Iklan B", effective_status: "PAUSED" }],
  ["GET", "/706?fields=campaign_id,adset_id,name,effective_status", { error: { message: "Service temporarily unavailable", code: 2 } }, 400],
  ["GET", "801/ads?fields=effective_status", { data: [{ effective_status: "ACTIVE" }, { effective_status: "ACTIVE" }] }],
  ["GET", "/707?fields=campaign_id,adset_id,name,effective_status", { campaign_id: "1", adset_id: "801", name: "Iklan D", effective_status: "ACTIVE" }],
  ["GET", "/707?fields=status", { status: "ACTIVE" }],
  ["POST", "/701", { success: true }],
];
const fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
  const url = decodeURIComponent(String(u));
  const metode = init?.method ?? "GET";
  const r = RUTE.find(([m, k]) => m === metode && (metode === "POST" ? url.endsWith(k) : url.includes(k)));
  if (!r) throw new Error(`tak terduga: ${metode} ${url}`);
  return new Response(JSON.stringify(r[2]), { status: r[3] ?? 200 });
});
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");

let gw: FakeSheetsGateway;
let repos: {
  perubahan: PerubahanRepo;
  aksi: AksiRepo;
  sheets: FakeSheetsGateway;
  config: { getProgram: ReturnType<typeof vi.fn>; listKampanye: ReturnType<typeof vi.fn>; appendLog: ReturnType<typeof vi.fn> };
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
  });
  resetEnvCacheForTests();
  vi.stubGlobal("fetch", fetchMock);
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  let tick = 0;
  repos = {
    perubahan: new PerubahanRepo(gw, CFG, () => new Date(Date.UTC(2026, 11, 12, 0, 0, tick++))),
    aksi: new AksiRepo(gw, CFG),
    sheets: gw,
    config: {
      getProgram: vi.fn(async (id: string) => (id === "sudan" ? program : id === "gaza" ? { ...program, id: "gaza", agenUbahLangsung: false } : null)),
      listKampanye: vi.fn(async () => [{ programId: "sudan", metaCampaignId: "1", nama: "K1" }]),
      appendLog: vi.fn(async () => {}),
    },
  };
  vi.mocked(createKerjaRepo).mockResolvedValue(repos as never);
  vi.mocked(sisaBudgetDari).mockReturnValue(async () => 20_000_000);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

const jeda = (adId = "701") => ({ jenis: "jeda", adId, alasan: "CPR 7 hari Rp61.000" });

describe("POST /api/agen/program/[id]/perubahan", () => {
  it("401 tanpa token", async () => {
    expect((await POST(post("sudan", jeda(), null), params("sudan"))).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("400 body bukan JSON atau tidak sah", async () => {
    const r1 = await POST(post("sudan", "{rusak"), params("sudan"));
    expect(r1.status).toBe(400);
    const r2 = await POST(post("sudan", { jenis: "lain", adId: "1", alasan: "x" }), params("sudan"));
    expect(r2.status).toBe(400);
    expect(await r2.json()).toEqual({ error: "Jenis harus jeda atau anggaran" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("404 program tidak ada", async () => {
    const res = await POST(post("hilang", jeda()), params("hilang"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Program tidak ditemukan" });
  });

  it("201 jeda berhasil, dengan sisaBudget dari gateway repo", async () => {
    const res = await POST(post("sudan", jeda()), params("sudan"));
    expect(res.status).toBe(201);
    const { perubahan } = await res.json();
    expect(perubahan).toMatchObject({ programId: "sudan", jenis: "jeda", targetId: "701", status: "berhasil" });
    expect(posts()).toHaveLength(1);
    expect(sisaBudgetDari).toHaveBeenCalledWith(gw);
    expect(await repos.perubahan.list()).toHaveLength(1);
  });

  it("403 izin mati, tanpa request ke Meta", async () => {
    const res = await POST(post("gaza", jeda()), params("gaza"));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: "Agen belum diizinkan mengubah iklan program ini secara langsung. Kirim usulan lewat POST /api/agen/program/gaza/usulan",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("403 kirim usulan untuk perubahan yang perlu izin pemilik, tanpa request ke Meta", async () => {
    const res = await POST(post("sudan", { jenis: "jeda", level: "adset", targetId: "801", alasan: "x" }), params("sudan"));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Perubahan ini perlu persetujuan pemilik: kirim usulan jeda iklan" });
    const r2 = await POST(post("sudan", { jenis: "target", adsetId: "801", target: { umurMin: 25 }, alasan: "x" }), params("sudan"));
    expect(r2.status).toBe(403);
    expect(await r2.json()).toEqual({ error: "Perubahan ini perlu persetujuan pemilik: kirim usulan ubah target" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("409 iklan tidak aktif", async () => {
    const res = await POST(post("sudan", jeda("703")), params("sudan"));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Iklan tidak sedang aktif" });
    expect(posts()).toEqual([]);
  });

  it("502 (bukan 500) bila tulisan Meta gagal dengan galat bukan MetaApiError (jaringan, batas waktu)", async () => {
    // POST /707 tidak ada di RUTE: fetch palsu melempar Error biasa, seperti galat jaringan.
    const res = await POST(post("sudan", jeda("707")), params("sudan"));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/^Meta: .*Keadaan di Meta sudah diperiksa: perubahan tidak terjadi$/);
    expect(await repos.perubahan.list()).toMatchObject([{ targetId: "707", status: "gagal" }]);
  });

  it("502 bila Meta galat", async () => {
    const res = await POST(post("sudan", jeda("706")), params("sudan"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Meta: Service temporarily unavailable (kode 2)" });
    expect(posts()).toEqual([]);
  });
});

describe("GET /api/agen/program/[id]/perubahan", () => {
  const dasar = {
    programId: "sudan", jenis: "jeda" as const, level: "ad" as const, targetId: "701", namaTarget: "Iklan A",
    sebelum: "ACTIVE", sesudah: "PAUSED", alasan: "x", status: "berhasil" as const, pesan: "",
  };

  it("401 tanpa token, 404 program tidak ada, 400 sejak salah format", async () => {
    expect((await GET(get("sudan", "", null), params("sudan"))).status).toBe(401);
    expect((await GET(get("hilang"), params("hilang"))).status).toBe(404);
    const res = await GET(get("sudan", "?sejak=12-12-2026"), params("sudan"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "sejak harus berformat yyyy-mm-dd" });
  });

  it("daftar perubahan program, terbaru dulu, disaring sejak", async () => {
    const a = await repos.perubahan.tambah(dasar);
    await repos.perubahan.tambah({ ...dasar, programId: "gaza" });
    const c = await repos.perubahan.tambah({ ...dasar, targetId: "702" });
    const semua = await (await GET(get("sudan"), params("sudan"))).json();
    expect(semua).toEqual({ perubahan: [c, a] });
    const sejak = await (await GET(get("sudan", "?sejak=2026-12-12"), params("sudan"))).json();
    expect(sejak).toEqual({ perubahan: [c, a] });
    const nanti = await (await GET(get("sudan", "?sejak=2026-12-13"), params("sudan"))).json();
    expect(nanti).toEqual({ perubahan: [] });
  });
});
