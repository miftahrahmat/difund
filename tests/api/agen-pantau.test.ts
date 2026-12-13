import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));
vi.mock("../../src/lib/program/budget", () => ({ sisaBudgetDari: vi.fn(), bacaHariSejak: vi.fn() }));

import { GET, POST } from "../../src/app/api/agen/program/[id]/pantau/route";
import { AksiRepo } from "../../src/lib/aksi/repo";
import { ConfigRepo } from "../../src/lib/config/repo";
import type { Program } from "../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { PerubahanRepo } from "../../src/lib/perubahan/repo";
import { bacaHariSejak, sisaBudgetDari } from "../../src/lib/program/budget";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";

const TOKEN = "t".repeat(40);
const CFG = "cfg";
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const get = (id: string, t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/program/${id}/pantau`, { headers: t ? { authorization: `Bearer ${t}` } : {} });
const post = (id: string, body: unknown, t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/program/${id}/pantau`, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: t ? { authorization: `Bearer ${t}` } : {},
  });

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "purchase",
  metabaseCardIds: [1], metabaseProgramParam: "", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: 50_000_000, tanggalMulaiIklan: "2026-12-01", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "",
  urlTujuan: "", agenUbahLangsung: false,
};

const STRUKTUR = {
  "1": {
    id: "1", name: "K1", effective_status: "ACTIVE", created_time: "2026-12-01T10:00:00+0700", daily_budget: "300000",
    adsets: { data: [{ id: "801", name: "AS1", effective_status: "ACTIVE", created_time: "t" }] },
    ads: { data: [{ id: "701", name: "Iklan A", effective_status: "ACTIVE", created_time: "t", adset_id: "801" }] },
  },
};
const BARIS = {
  ad_id: "701", adset_id: "801", campaign_id: "1", spend: "90000", impressions: "9000", inline_link_clicks: "90",
  frequency: "1.5", quality_ranking: "AVERAGE", actions: [{ action_type: "purchase", value: "3" }],
};

let insightsGagal = false;
const fetchMock = vi.fn(async (u: unknown) => {
  const url = new URL(String(u));
  if (url.searchParams.get("fields") === "currency") return new Response(JSON.stringify({ currency: "IDR" }));
  if (url.searchParams.has("ids")) return new Response(JSON.stringify(STRUKTUR));
  if (url.pathname.endsWith("/insights")) {
    if (insightsGagal) {
      return new Response(JSON.stringify({ error: { message: "Service temporarily unavailable", code: 2 } }), { status: 400 });
    }
    return new Response(JSON.stringify({ data: [BARIS] }));
  }
  throw new Error(`tak terduga: ${url}`);
});

let gw: FakeSheetsGateway;
let config: ConfigRepo;

beforeEach(async () => {
  vi.clearAllMocks();
  insightsGagal = false;
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
  });
  resetEnvCacheForTests();
  vi.stubGlobal("fetch", fetchMock);
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  gw.seedTab(CFG, "Kampanye", [["program_id"]]);
  gw.seedTab(CFG, "Log", [["waktu"]]);
  config = new ConfigRepo(gw, CFG);
  await config.upsertProgram(program);
  await config.setKampanye("sudan", [{ programId: "sudan", metaCampaignId: "1", nama: "K1" }]);
  vi.mocked(createKerjaRepo).mockResolvedValue({
    perubahan: new PerubahanRepo(gw, CFG),
    aksi: new AksiRepo(gw, CFG),
    sheets: gw,
    config,
  } as never);
  vi.mocked(sisaBudgetDari).mockReturnValue(async () => 20_000_000);
  vi.mocked(bacaHariSejak).mockResolvedValue([]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("GET /api/agen/program/[id]/pantau", () => {
  it("401 tanpa token", async () => {
    expect((await GET(get("sudan", null), params("sudan"))).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("404 program tidak ada", async () => {
    const res = await GET(get("hilang"), params("hilang"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Program tidak ditemukan" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("200 DataPantau dari Meta dan Sheets", async () => {
    const res = await GET(get("sudan"), params("sudan"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.program).toEqual({
      id: "sudan", nama: "Sudan", agenUbahLangsung: false, sisaBudget: 20_000_000, targetCpr: 30000, terakhirDipantau: null,
    });
    expect(data.pelacakan).toEqual({ hasilMeta3: 3, hasilMeta7: 3, belanjaMeta3: 90000, transaksi3: 0, transaksi7: 0 });
    expect(data.kampanye[0].adset[0].iklan[0]).toMatchObject({ id: "701", kontenTugasId: "", perubahanTerakhir: null });
    expect(data.kampanye[0].angka.h7).toEqual({ belanja: 90000, hasil: 3, cpr: 30000, ctr: 0.01, frekuensi: null, kualitas: "" });
    expect(sisaBudgetDari).toHaveBeenCalledWith(gw);
    expect(bacaHariSejak).toHaveBeenCalledWith(gw, "s", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
  });

  it("502 bila Meta gagal dibaca", async () => {
    insightsGagal = true;
    const res = await GET(get("sudan"), params("sudan"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Meta: Service temporarily unavailable (kode 2)" });
  });
});

describe("POST /api/agen/program/[id]/pantau", () => {
  it("401 tanpa token", async () => {
    expect((await POST(post("sudan", { ringkasan: "ok" }, null), params("sudan"))).status).toBe(401);
  });

  it("400 body tidak sah", async () => {
    expect((await POST(post("sudan", "{rusak"), params("sudan"))).status).toBe(400);
    const kosong = await POST(post("sudan", { ringkasan: "  " }), params("sudan"));
    expect(kosong.status).toBe(400);
    expect(await kosong.json()).toEqual({ error: "Ringkasan wajib diisi" });
    const panjang = await POST(post("sudan", { ringkasan: "x".repeat(2001) }), params("sudan"));
    expect(await panjang.json()).toEqual({ error: "Ringkasan maksimal 2000 karakter" });
    const pribadi = await POST(post("sudan", { ringkasan: "hubungi 081234567890" }), params("sudan"));
    expect(pribadi.status).toBe(400);
    expect(await pribadi.json()).toEqual({ error: "Isi tidak boleh memuat email atau nomor telepon" });
    expect(await config.recentLogs(10)).toEqual([]);
  });

  it("404 program tidak ada", async () => {
    const res = await POST(post("hilang", { ringkasan: "ok" }), params("hilang"));
    expect(res.status).toBe(404);
    expect(await config.recentLogs(10)).toEqual([]);
  });

  it("201 mencatat Log pantau; GET berikutnya membaca terakhirDipantau", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-12T17:30:00Z")); // 13 Des 00.30 WIB
    const res = await POST(post("sudan", { ringkasan: "Semua iklan masih belajar." }), params("sudan"));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ terakhirDipantau: "2026-12-12T17:30:00.000Z" });
    expect(await config.recentLogs(10)).toEqual([
      {
        waktu: "2026-12-12T17:30:00.000Z", jenis: "pantau", programId: "sudan", tanggalMulai: "2026-12-13",
        tanggalSelesai: "2026-12-13", status: "berhasil", pesan: "Semua iklan masih belajar.",
      },
    ]);
    const data = await (await GET(get("sudan"), params("sudan"))).json();
    expect(data.program.terakhirDipantau).toBe("2026-12-12T17:30:00.000Z");
  });
});
