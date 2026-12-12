import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/config/createRepo", () => ({ createSheetsContext: vi.fn() }));
vi.mock("../../src/lib/analysis/cache", () => ({ loadBahanCached: vi.fn() }));

import { GET as GETbahan } from "../../src/app/api/agen/bahan/route";
import { GET as GETprogram } from "../../src/app/api/agen/program/route";
import { loadBahanCached } from "../../src/lib/analysis/cache";
import { createSheetsContext } from "../../src/lib/config/createRepo";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { GoogleNotConnectedError } from "../../src/lib/google/client";

const TOKEN = "t".repeat(40);
const req = (path: string, token?: string) =>
  new Request(`http://x${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

const programA = {
  id: "A",
  nama: "Program A",
  spreadsheetId: "SECRET-SHEET-ID",
  metaAdAccountId: "999",
  metaResultActionType: "purchase",
  metabaseCardIds: [1],
  metabaseProgramParam: "",
  aktif: true,
  namaMitra: "Mitra",
  logoFileId: "SECRET-LOGO-ID",
  budgetIklan: 1000,
  tanggalMulaiIklan: "2026-11-01",
  folderKontenId: "SECRET-FOLDER-ID",
  metaPageId: "",
  metaIgUserId: "",
  urlTujuan: "",
};
const programB = { ...programA, id: "B", nama: "Program B", aktif: false };
const listPrograms = vi.fn();
const listKampanye = vi.fn();

function setEnv(agent: string | undefined) {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: "cfg",
    META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb",
    METABASE_API_KEY: "k",
    CRON_SECRET: "c",
  });
  if (agent === undefined) delete process.env.AGENT_TOKEN;
  else process.env.AGENT_TOKEN = agent;
  resetEnvCacheForTests();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-11T03:00:00Z")); // kemarin WIB = 2026-12-10
  setEnv(TOKEN);
  listPrograms.mockResolvedValue([programA, programB]);
  listKampanye.mockImplementation(async (id?: string) =>
    [
      { programId: "A", metaCampaignId: "111", nama: "Kampanye 1" },
      { programId: "B", metaCampaignId: "222", nama: "Kampanye 2" },
    ].filter((k) => id === undefined || k.programId === id),
  );
  vi.mocked(createSheetsContext).mockResolvedValue({
    gw: { fake: true },
    repo: { listPrograms, listKampanye },
  } as never);
  vi.mocked(loadBahanCached).mockResolvedValue({ programId: "A" } as never);
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("auth", () => {
  it("503 bila AGENT_TOKEN tidak diisi, untuk kedua endpoint", async () => {
    setEnv(undefined);
    for (const res of [
      await GETprogram(req("/api/agen/program", TOKEN)),
      await GETbahan(req("/api/agen/bahan?program=A", TOKEN)),
    ]) {
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "API agen belum diaktifkan" });
    }
    expect(loadBahanCached).not.toHaveBeenCalled();
  });
  it("503 (bukan crash) bila AGENT_TOKEN string kosong", async () => {
    setEnv("");
    expect((await GETprogram(req("/api/agen/program", TOKEN))).status).toBe(503);
  });
  it("401 tanpa header, token salah, dan token panjang sama tapi beda", async () => {
    for (const t of [undefined, "salah", "x".repeat(TOKEN.length)]) {
      const res = await GETbahan(req("/api/agen/bahan?program=A", t));
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Tidak diizinkan" });
      expect((await GETprogram(req("/api/agen/program", t))).status).toBe(401);
    }
    expect(loadBahanCached).not.toHaveBeenCalled();
    expect(createSheetsContext).not.toHaveBeenCalled();
  });
});

describe("GET /api/agen/program", () => {
  it("200 berisi program dan kampanyenya, tanpa spreadsheetId", async () => {
    const body = await (await GETprogram(req("/api/agen/program", TOKEN))).json();
    expect(body.program).toHaveLength(2);
    expect(Object.keys(body.program[0]).sort()).toEqual(
      [
        "adaLinkKonten", "adaLogo", "aktif", "budgetIklan", "id", "kampanye", "metaResultActionType",
        "nama", "namaMitra", "slug", "tanggalMulaiIklan", "urlHalaman",
      ].sort(),
    );
    for (const rahasia of ["SECRET-LOGO-ID", "SECRET-FOLDER-ID", "999"])
      expect(JSON.stringify(body)).not.toContain(rahasia);
    expect(body.program[0]).toMatchObject({
      id: "A",
      nama: "Program A",
      aktif: true,
      metaResultActionType: "purchase",
      kampanye: [{ id: "111", nama: "Kampanye 1" }],
    });
    expect(body.program[1].aktif).toBe(false);
    expect(JSON.stringify(body)).not.toContain("spreadsheet");
    expect(JSON.stringify(body)).not.toContain("SECRET-SHEET-ID");
  });
});

describe("GET /api/agen/bahan", () => {
  it("default 30 hari berakhir kemarin WIB", async () => {
    const res = await GETbahan(req("/api/agen/bahan?program=A", TOKEN));
    expect(res.status).toBe(200);
    expect(vi.mocked(loadBahanCached).mock.calls[0][0]).toMatchObject({
      since: "2026-11-11",
      until: "2026-12-10",
      campaignIds: ["111"],
      program: { id: "A" },
    });
  });
  it("sel kampanye kosong tidak ikut campaignIds", async () => {
    listKampanye.mockResolvedValueOnce([
      { programId: "A", metaCampaignId: "111", nama: "K1" },
      { programId: "A", metaCampaignId: "", nama: "K2" },
    ]);
    await GETbahan(req("/api/agen/bahan?program=A", TOKEN));
    expect(vi.mocked(loadBahanCached).mock.calls[0][0].campaignIds).toEqual(["111"]);
  });
  it("memakai dari dan sampai bila diberikan", async () => {
    await GETbahan(req("/api/agen/bahan?program=A&dari=2026-12-01&sampai=2026-12-10", TOKEN));
    expect(vi.mocked(loadBahanCached).mock.calls[0][0]).toMatchObject({
      since: "2026-12-01",
      until: "2026-12-10",
    });
  });
  it.each([
    ["program=A&dari=2026-12-05&sampai=2026-12-01"],
    ["program=A&dari=2026-08-01&sampai=2026-12-01"],
    ["program=A&dari=2026-12-01&sampai=2026-12-11"],
    ["program=A&dari=1-12-2026&sampai=2026-12-05"],
    ["program=A&dari=2026-02-30&sampai=2026-03-05"],
    ["program=A&dari=2026-12-01"],
    ["program=A&sampai=2026-12-01"],
    ["dari=2026-12-01&sampai=2026-12-05"],
    ["program="],
  ])("400 untuk %s", async (qs) => {
    const res = await GETbahan(req(`/api/agen/bahan?${qs}`, TOKEN));
    expect(res.status).toBe(400);
    expect(typeof (await res.json()).error).toBe("string");
    expect(loadBahanCached).not.toHaveBeenCalled();
  });
  it("400 program wajib diisi", async () => {
    const res = await GETbahan(req("/api/agen/bahan", TOKEN));
    expect(await res.json()).toEqual({ error: "Parameter program wajib diisi" });
  });
  it("404 untuk program tidak dikenal", async () => {
    const res = await GETbahan(req("/api/agen/bahan?program=Z", TOKEN));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Program tidak ditemukan" });
    expect(loadBahanCached).not.toHaveBeenCalled();
  });
  it("409 bila Google belum tersambung", async () => {
    vi.mocked(createSheetsContext).mockRejectedValueOnce(new GoogleNotConnectedError());
    const res = await GETbahan(req("/api/agen/bahan?program=A", TOKEN));
    expect(res.status).toBe(409);
  });
  it("500 tersaring bila pemuatan gagal", async () => {
    vi.mocked(loadBahanCached).mockRejectedValueOnce(new Error("meledak"));
    const res = await GETbahan(req("/api/agen/bahan?program=A", TOKEN));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Terjadi kesalahan: meledak" });
  });
});
