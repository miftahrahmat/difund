import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));

import { POST } from "../../src/app/api/agen/program/[id]/usulan/route";
import { AksiRepo } from "../../src/lib/aksi/repo";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { KontenRepo } from "../../src/lib/konten/repo";
import { LaporanRepo } from "../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../src/lib/tugas/repo";

const TOKEN = "t".repeat(40);
const CFG = "cfg";
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (id: string, body: unknown, t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/program/${id}/usulan`, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: t ? { authorization: `Bearer ${t}` } : {},
  });

const program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "", urlTujuan: "",
  agenUbahLangsung: false,
};

const RUTE: [string, unknown, number?][] = [
  ["/888?fields=campaign_id", { campaign_id: "1", name: "Iklan A", effective_status: "PAUSED" }],
  ["/889?fields=campaign_id", { campaign_id: "9", name: "Iklan lain", effective_status: "ACTIVE" }],
  ["/500?fields=campaign_id", { error: { message: "Service temporarily unavailable", code: 2 } }, 400],
];
const fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
  const url = decodeURIComponent(String(u));
  const r = RUTE.find(([k]) => url.includes(k));
  if (!r) throw new Error(`tak terduga: ${url} ${init?.method ?? "GET"}`);
  return new Response(JSON.stringify(r[1]), { status: r[2] ?? 200 });
});

let repos: {
  keputusan: KeputusanRepo; tugas: TugasRepo; riwayat: RiwayatRepo; laporan: LaporanRepo; konten: KontenRepo; aksi: AksiRepo;
  config: { getProgram: ReturnType<typeof vi.fn>; listKampanye: ReturnType<typeof vi.fn> };
  sheets: FakeSheetsGateway;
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
  const gw = new FakeSheetsGateway();
  repos = {
    keputusan: new KeputusanRepo(gw, CFG),
    tugas: new TugasRepo(gw, CFG),
    riwayat: new RiwayatRepo(gw, CFG),
    laporan: new LaporanRepo(gw, CFG),
    konten: new KontenRepo(gw, CFG),
    aksi: new AksiRepo(gw, CFG),
    config: {
      getProgram: vi.fn(async (id: string) => (id === "sudan" ? program : null)),
      listKampanye: vi.fn(async () => [{ programId: "sudan", metaCampaignId: "1", nama: "K1" }]),
    },
    sheets: gw,
  };
  vi.mocked(createKerjaRepo).mockResolvedValue(repos as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

const nyalakan = (patch: Record<string, unknown> = {}) => ({
  jenis: "jeda iklan",
  judul: "Nyalakan kembali Iklan A",
  isi: "CPR 7 hari sebelum dijeda di bawah target",
  aksi: { level: "ad", targetId: "888", alasan: "Iklan terbaik di ad set", nyalakan: true },
  ...patch,
});

describe("POST /api/agen/program/[id]/usulan", () => {
  it("401 tanpa token", async () => {
    expect((await POST(post("sudan", nyalakan(), null), params("sudan"))).status).toBe(401);
  });

  it("400 body bukan JSON atau tidak sah; tanpa tugas", async () => {
    expect((await POST(post("sudan", "{", TOKEN), params("sudan"))).status).toBe(400);
    const r1 = await POST(post("sudan", nyalakan({ jenis: "iklan baru" })), params("sudan"));
    expect(r1.status).toBe(400);
    expect(await r1.json()).toEqual({ error: "Jenis usulan harus jeda iklan, ubah anggaran, atau ubah target" });
    const r2 = await POST(post("sudan", nyalakan({ judul: "Telepon 081234567890" })), params("sudan"));
    expect(r2.status).toBe(400);
    expect(await r2.json()).toEqual({ error: "Isi tidak boleh memuat email atau nomor telepon" });
    const r3 = await POST(post("sudan", nyalakan({ aksi: { level: "ad", alasan: "x" } })), params("sudan"));
    expect(r3.status).toBe(400);
    expect(await r3.json()).toEqual({ error: "ID target wajib diisi" });
    expect(await repos.tugas.list()).toEqual([]);
  });

  it("404 program tidak ada", async () => {
    const res = await POST(post("gaza", nyalakan()), params("gaza"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Program tidak ditemukan" });
  });

  it("201 { tugas, aksi }: tugas menunggu persetujuan, aksi rencana, hanya GET ke Meta", async () => {
    const res = await POST(post("sudan", nyalakan()), params("sudan"));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.tugas).toMatchObject({
      keputusanId: "", indukId: "", programId: "sudan", jenis: "jeda iklan", peran: "pengelola iklan",
      status: "menunggu persetujuan", hasil: "Iklan terbaik di ad set",
    });
    expect(body.aksi).toMatchObject({
      tugasId: body.tugas.id, status: "rencana", rincian: { level: "ad", targetId: "888", nyalakan: true },
    });
    expect(fetchMock.mock.calls.every(([, init]) => (init?.method ?? "GET") === "GET")).toBe(true);
  });

  it("409 saat usulan lama untuk objek yang sama masih menunggu; diterima setelah disetujui", async () => {
    const r1 = await POST(post("sudan", nyalakan()), params("sudan"));
    const lama = (await r1.json()).tugas;
    const r2 = await POST(post("sudan", nyalakan()), params("sudan"));
    expect(r2.status).toBe(409);
    expect(await r2.json()).toEqual({ error: `Usulan untuk objek ini masih menunggu (${lama.id})` });
    await repos.tugas.update(lama.id, { status: "disetujui" });
    expect((await POST(post("sudan", nyalakan()), params("sudan"))).status).toBe(201);
  });

  it("400 dari validasi aksi, tanpa tugas; galat Meta → 502", async () => {
    const r1 = await POST(post("sudan", nyalakan({ aksi: { level: "ad", targetId: "889", alasan: "x" } })), params("sudan"));
    expect(r1.status).toBe(400);
    expect(await r1.json()).toEqual({ error: "Target bukan milik kampanye program ini" });
    const r2 = await POST(post("sudan", nyalakan({ aksi: { level: "ad", targetId: "500", alasan: "x" } })), params("sudan"));
    expect(r2.status).toBe(502);
    expect((await r2.json()).error).toMatch(/^Meta: /);
    expect(await repos.tugas.list()).toEqual([]);
  });
});
