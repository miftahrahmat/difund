import { beforeEach, describe, expect, it, vi } from "vitest";
import { CATATAN_DONASI, loadBahan, monthRange } from "../../../src/lib/analysis/bahan";
import { fetchAdCreatives, fetchAdDaily, fetchAdPerf } from "../../../src/lib/meta/ads";
import { fetchActivities, fetchBreakdown } from "../../../src/lib/meta/breakdowns";
import { fetchDailyMeta } from "../../../src/lib/meta/insights";
import { loadProgramMonth } from "../../../src/lib/report/dashboard";
import type { Program } from "../../../src/lib/config/types";
import type { SheetsGateway } from "../../../src/lib/sheets/gateway";

vi.mock("../../../src/lib/meta/ads");
vi.mock("../../../src/lib/meta/breakdowns");
vi.mock("../../../src/lib/meta/insights");
vi.mock("../../../src/lib/report/dashboard");

const program = { id: "p1", nama: "P", spreadsheetId: "s", metaAdAccountId: "123", metaResultActionType: "lead" } as unknown as Program;
const gw = {} as SheetsGateway;
const input = { program, campaignIds: ["c1"], since: "2026-12-01", until: "2026-12-14" };

const perf = (adId: string, spend: number, extra: object = {}) =>
  ({ adId, adName: adId, spend, impressions: 10000, linkClicks: 100, frequency: 1, result: 5, plays3s: 0, thruplays: 0, ...extra }) as never;
const day = (date: string, n: number) => ({ date, isiForm: n, transaksi: n, donaturBaru: n, raihanWeb: n * 10, biaya: n * 100 });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchAdPerf).mockResolvedValue([]);
  vi.mocked(fetchAdCreatives).mockResolvedValue(new Map());
  vi.mocked(fetchAdDaily).mockResolvedValue([]);
  vi.mocked(fetchBreakdown).mockResolvedValue([]);
  vi.mocked(fetchActivities).mockResolvedValue([]);
  vi.mocked(fetchDailyMeta).mockResolvedValue([]);
  vi.mocked(loadProgramMonth).mockResolvedValue({ program, tabs: [], month: null });
});

describe("loadBahan", () => {
  it("tanpa kampanye: adaKampanye false, bagian Meta ok dengan isi kosong, tidak memanggil Meta", async () => {
    const b = await loadBahan({ ...input, campaignIds: [], until: "2026-12-07" }, { gw });
    expect(b.adaKampanye).toBe(false);
    expect(b.konten).toEqual({ ok: true, data: [] });
    expect(b.kelelahan).toEqual({ ok: true, data: [] });
    expect(b.riwayat).toEqual({ ok: true, data: [] });
    expect(b.audiens).toEqual({ ok: true, data: { usiaGender: [], penempatan: [], provinsi: [] } });
    expect(b.waktu.ok && b.waktu.data.jam).toEqual([]);
    expect(b.waktu.ok && b.waktu.data.hari).toHaveLength(7);
    for (const f of [fetchAdPerf, fetchAdCreatives, fetchAdDaily, fetchBreakdown, fetchActivities, fetchDailyMeta]) {
      expect(f).not.toHaveBeenCalled();
    }
    expect(b.catatan).toContain(CATATAN_DONASI);
    expect(b.donasi.ok).toBe(true);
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
    vi.mocked(fetchAdPerf).mockImplementation(async (a) => {
      if (a.since === "2026-12-08") return [perf("A1", 50, { frequency: 3.5, linkClicks: 150 }), perf("A2", 90)];
      if (a.since === "2026-12-01" && a.until === "2026-12-07") return [perf("A1", 50, { linkClicks: 200 })];
      return [perf("A2", 300), perf("A1", 400)];
    });
    vi.mocked(fetchAdCreatives).mockResolvedValue(new Map([["A1", { adId: "A1", videoId: "", thumbnailUrl: "t", imageUrl: "" } as never]]));
    const b = await loadBahan(input, { gw });
    expect(fetchAdPerf).toHaveBeenCalledTimes(3);
    const calls = vi.mocked(fetchAdPerf).mock.calls.map(([a]) => [a.since, a.until]);
    expect(calls).toEqual([["2026-12-01", "2026-12-14"], ["2026-12-08", "2026-12-14"], ["2026-12-01", "2026-12-07"]]);
    if (!b.konten.ok) throw new Error("konten");
    expect(b.konten.data.map((k) => k.adId)).toEqual(["A1", "A2"]);
    expect(b.konten.data[0].creative?.thumbnailUrl).toBe("t");
    expect(b.konten.data[1].creative).toBeNull();
    expect(b.konten.data[0].kelelahan.lelah).toBe(true);
  });

  it("creative gagal: konten tetap ok dengan creative null, catatan tersaring, lengkap false", async () => {
    vi.mocked(fetchAdPerf).mockResolvedValue([perf("A1", 10)]);
    vi.mocked(fetchAdCreatives).mockRejectedValue(new Error("gagal access_token=EAAB" + "x".repeat(30)));
    const b = await loadBahan(input, { gw });
    expect(b.konten.ok && b.konten.data[0].creative).toBeNull();
    const line = b.catatan.find((c) => c.startsWith("Creative iklan gagal dimuat: "));
    expect(line).toBeDefined();
    expect(line).not.toContain("EAAB");
    expect(b.lengkap).toBe(false);
  });

  it("semua ok tanpa fallback: lengkap true, tanpa catatan kegagalan", async () => {
    vi.mocked(fetchAdPerf).mockResolvedValue([perf("A1", 10)]);
    const b = await loadBahan(input, { gw });
    expect(b.lengkap).toBe(true);
    expect(b.catatan).toEqual([CATATAN_DONASI]);
  });

  it("jendela kelelahan gagal: konten dan kelelahan tetap ok, catatan ditambahkan", async () => {
    vi.mocked(fetchAdPerf).mockImplementation(async (a) => {
      if (a.since === "2026-12-08") throw new Error("rate limit");
      return [perf("A1", 10)];
    });
    const b = await loadBahan(input, { gw });
    expect(b.konten.ok).toBe(true);
    expect(b.kelelahan.ok).toBe(true);
    if (!b.konten.ok) throw new Error("konten");
    expect(b.konten.data[0].kelelahan).toMatchObject({ lelah: false, ctrBaru: null });
    expect(b.catatan).toContain("Data kelelahan 7 hari gagal dimuat: rate limit");
    expect(b.lengkap).toBe(false);
  });

  it("perf gagal: konten dan kelelahan gagal, audiens tetap ok", async () => {
    vi.mocked(fetchAdPerf).mockRejectedValue(new Error("token kedaluwarsa"));
    const b = await loadBahan(input, { gw });
    expect(b.lengkap).toBe(false);
    expect(b.konten.ok).toBe(false);
    expect(b.kelelahan.ok).toBe(false);
    expect(b.audiens.ok).toBe(true);
  });

  it("kelelahan memuat maksimal 5 iklan spend terbesar dan meminta harian hanya untuk id itu", async () => {
    const rows = Array.from({ length: 7 }, (_, i) => perf(`A${i}`, i + 1));
    vi.mocked(fetchAdPerf).mockResolvedValue(rows);
    vi.mocked(fetchAdCreatives).mockResolvedValue(new Map([["A6", { adId: "A6", thumbnailUrl: "", imageUrl: "img" } as never]]));
    vi.mocked(fetchAdDaily).mockResolvedValue([
      { adId: "A6", date: "2026-12-02", spend: 10, impressions: 100, linkClicks: 5, frequency: 1.5, result: 2 },
      { adId: "A6", date: "2026-12-01", spend: 10, impressions: 0, linkClicks: 0, frequency: 0, result: 0 },
    ]);
    const b = await loadBahan(input, { gw });
    expect(vi.mocked(fetchAdDaily).mock.calls[0][0].adIds).toEqual(["A6", "A5", "A4", "A3", "A2"]);
    if (!b.kelelahan.ok) throw new Error("kelelahan");
    expect(b.kelelahan.data).toHaveLength(5);
    const first = b.kelelahan.data[0];
    expect(first.thumbnailUrl).toBe("img");
    expect(first.harian.map((h) => h.date)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(first.harian[0]).toMatchObject({ ctr: null, costPerResult: null });
    expect(first.harian[1]).toMatchObject({ ctr: 0.05, costPerResult: 5, frequency: 1.5 });
  });

  it("donasi menjumlahkan hari dalam rentang dari tab bulan, termasuk lintas dua bulan", async () => {
    vi.mocked(loadProgramMonth).mockImplementation(async (_g, _p, m) => ({
      program,
      tabs: [],
      month: {
        days: m === "2026-11-01"
          ? [day("2026-11-28", 1), day("2026-11-29", 2), day("2026-11-30", 3)]
          : [day("2026-12-01", 4), day("2026-12-02", 5), day("2026-12-03", 6)],
      },
    } as never));
    const b = await loadBahan({ ...input, since: "2026-11-29", until: "2026-12-02" }, { gw });
    expect(b.donasi).toEqual({ ok: true, data: { biaya: 1400, isiForm: 14, transaksi: 14, donaturBaru: 14, raihanWeb: 140 } });
  });

  it("donasi: error dari loadProgramMonth menjadi bagian gagal; bulan tanpa tab bernilai nol", async () => {
    vi.mocked(loadProgramMonth).mockResolvedValue({ program, tabs: [], month: null, error: "sheet rusak" });
    const b = await loadBahan(input, { gw });
    expect(b.donasi).toEqual({ ok: false, error: "sheet rusak" });
    vi.mocked(loadProgramMonth).mockResolvedValue({ program, tabs: [], month: null });
    const c = await loadBahan(input, { gw });
    expect(c.donasi).toEqual({ ok: true, data: { biaya: 0, isiForm: 0, transaksi: 0, donaturBaru: 0, raihanWeb: 0 } });
  });
});

describe("monthRange", () => {
  it("monthRange", () => {
    expect(monthRange("2026-12-01", "2026-12-10")).toEqual({ since: "2026-12-01", until: "2026-12-10" });
    expect(monthRange("2026-11-01", "2026-12-10")).toEqual({ since: "2026-11-01", until: "2026-11-30" });
    expect(monthRange("2027-01-01", "2026-12-10")).toBeNull();
  });
});
