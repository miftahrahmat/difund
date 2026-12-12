import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/config/createRepo", () => ({ createSheetsContext: vi.fn() }));

import { GET } from "../../src/app/api/agen/program/[id]/meta/route";
import { createSheetsContext } from "../../src/lib/config/createRepo";
import { resetEnvCacheForTests } from "../../src/lib/env";

const TOKEN = "t".repeat(40);
const req = (t: string | null = TOKEN) =>
  new Request("http://x/api/agen/program/A/meta", { headers: t ? { authorization: `Bearer ${t}` } : {} });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

const program = { id: "A", nama: "Prog A", metaAdAccountId: "77" };
let repo: { getProgram: ReturnType<typeof vi.fn>; listKampanye: ReturnType<typeof vi.fn> };
let rute: [string, unknown, number?][];
const fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
  const url = decodeURIComponent(String(u));
  const r = rute.find(([k]) => url.includes(k));
  if (!r) throw new Error(`tak terduga: ${url} ${init?.method ?? "GET"}`);
  return new Response(JSON.stringify(r[1]), { status: r[2] ?? 200 });
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
  });
  resetEnvCacheForTests();
  vi.stubGlobal("fetch", fetchMock);
  rute = [
    ["act_77?fields=currency", { currency: "IDR" }],
    ["?ids=1&fields=", { "1": { id: "1", name: "K1", effective_status: "ACTIVE", objective: "OUTCOME_SALES", daily_budget: "100000" } }],
    ["/1/adsets?", { data: [{ id: "11", name: "AS", effective_status: "ACTIVE", daily_budget: "50000", is_dynamic_creative: false }] }],
  ];
  repo = {
    getProgram: vi.fn(async (id: string) => (id === "A" ? program : null)),
    listKampanye: vi.fn().mockResolvedValue([{ programId: "A", metaCampaignId: "1", nama: "K1" }]),
  };
  vi.mocked(createSheetsContext).mockResolvedValue({ gw: {}, repo } as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("GET /api/agen/program/[id]/meta", () => {
  it("401 tanpa token", async () => {
    expect((await GET(req(null), ctx("A"))).status).toBe(401);
  });
  it("404 program tak dikenal", async () => {
    const res = await GET(req(), ctx("Z"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Program tidak ditemukan" });
  });
  it("200 berisi mataUang dan kampanye, hanya GET", async () => {
    const res = await GET(req(), ctx("A"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      mataUang: "IDR",
      kampanye: [
        {
          id: "1", nama: "K1", status: "ACTIVE", objective: "OUTCOME_SALES", anggaranHarian: 100000, anggaranTotal: null,
          adset: [{ id: "11", nama: "AS", status: "ACTIVE", anggaranHarian: 50000, anggaranTotal: null, dinamis: false }],
        },
      ],
    });
    expect(repo.listKampanye).toHaveBeenCalledWith("A");
    expect(fetchMock.mock.calls.every(([, init]) => (init?.method ?? "GET") === "GET")).toBe(true);
  });
  it("program tanpa kampanye → kampanye []", async () => {
    repo.listKampanye.mockResolvedValue([]);
    const res = await GET(req(), ctx("A"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ mataUang: "IDR", kampanye: [] });
  });
  it("galat Meta → 502 Meta: <pesan>", async () => {
    rute = [["act_77?fields=currency", { error: { message: "Invalid OAuth access token", code: 190 } }, 400]];
    const res = await GET(req(), ctx("A"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Meta: Invalid OAuth access token (kode 190)" });
  });
  it("galat lain → 500", async () => {
    repo.listKampanye.mockRejectedValue(new Error("sheets mati"));
    const res = await GET(req(), ctx("A"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Terjadi kesalahan: sheets mati" });
  });
});
