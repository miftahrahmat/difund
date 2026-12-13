import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/report/monthTab", () => ({
  writeRows: vi.fn(async () => {}),
  diffCount: vi.fn(async () => 7),
}));

import { previewPull, runPull, type PullDeps } from "../../../src/lib/pull/runPull";
import { MetaApiError } from "../../../src/lib/meta/insights";
import { GoogleNotConnectedError } from "../../../src/lib/google/client";
import { diffCount, writeRows } from "../../../src/lib/report/monthTab";
import type { DailyRow } from "../../../src/lib/report/rows";
import type { Kampanye, Program } from "../../../src/lib/config/types";

const prog = (id: string, over: Partial<Program> = {}): Program => ({
  id,
  nama: id,
  spreadsheetId: `ss-${id}`,
  metaAdAccountId: `acc-${id}`,
  metaResultActionType: "lead",
  metabaseCardIds: [701],
  metabaseProgramParam: id,
  aktif: true,
  namaMitra: "",
  logoFileId: "",
  budgetIklan: null,
  tanggalMulaiIklan: "",
  folderKontenId: "",
  metaPageId: "",
  metaIgUserId: "",
  urlTujuan: "",
  agenUbahLangsung: false,
  ...over,
});

function makeDeps(opts: {
  programs?: Program[];
  kampanye?: Kampanye[];
  active?: Record<string, string[]>;
  now?: string;
}) {
  const programs = opts.programs ?? [prog("A"), prog("B"), prog("C", { aktif: false })];
  const kampanye = opts.kampanye ?? [
    { programId: "A", metaCampaignId: "a1", nama: "a1" },
    { programId: "A", metaCampaignId: "a2", nama: "a2" },
    { programId: "B", metaCampaignId: "b1", nama: "b1" },
    { programId: "C", metaCampaignId: "c1", nama: "c1" },
  ];
  const active = opts.active ?? { A: ["a1"], B: [], C: ["c1"] };
  const appendLog = vi.fn(async () => {});
  const fetchDailyMeta = vi.fn(async () => []);
  const fetchReach = vi.fn(async () => 123);
  const fetchAccountTimezone = vi.fn<(id: string) => Promise<string>>(async () => "Asia/Jakarta");
  const fetchActiveCampaignIds = vi.fn(async (a: { adAccountId: string }) => active[a.adAccountId.replace("acc-", "")] ?? []);
  const fetchDailyWeb = vi.fn(async (a: { cardId: number; since: string }) => [
    { date: a.since, isiForm: a.cardId === 701 ? 1 : 10, transaksi: 0, donaturBaru: 0, raihanDonasi: 0 },
  ]);
  const deps = {
    repo: {
      listPrograms: async () => programs,
      listKampanye: async (id?: string) => kampanye.filter((k) => id === undefined || k.programId === id),
      appendLog,
    },
    gw: {},
    meta: { fetchDailyMeta, fetchReach, fetchActiveCampaignIds, fetchAccountTimezone },
    web: { fetchDailyWeb },
    now: () => new Date(opts.now ?? "2026-12-11T00:00:00Z"),
  } as unknown as PullDeps;
  return { deps, appendLog, fetchDailyMeta, fetchReach, fetchActiveCampaignIds, fetchDailyWeb, fetchAccountTimezone };
}

const writeCalls = () =>
  vi.mocked(writeRows).mock.calls as unknown as [unknown, string, DailyRow[], Map<string, number>][];

beforeEach(() => vi.clearAllMocks());

describe("runPull terjadwal", () => {
  it("memproses program aktif, melewati yang tanpa kampanye aktif", async () => {
    const t = makeDeps({});
    const res = await runPull({ mode: "terjadwal" }, t.deps);
    expect(res.map((r) => [r.programId, r.status])).toEqual([
      ["A", "berhasil"],
      ["B", "dilewati"],
    ]);
    expect(res[1].pesan).toBe("Tidak ada kampanye aktif");
    expect(res[0]).toMatchObject({ pesan: "1 hari ditulis", rowsWritten: 1 });
    expect(t.fetchDailyMeta).toHaveBeenCalledTimes(1);
    expect(t.fetchDailyMeta).toHaveBeenCalledWith({
      adAccountId: "acc-A",
      campaignIds: ["a1", "a2"],
      resultActionType: "lead",
      since: "2026-12-10",
      until: "2026-12-10",
    });
    expect(t.fetchReach).toHaveBeenCalledWith({
      adAccountId: "acc-A",
      campaignIds: ["a1", "a2"],
      since: "2026-12-01",
      until: "2026-12-10",
    });
    expect(t.appendLog).toHaveBeenCalledTimes(1);
  });

  it("program tanpa kampanye terpetakan dilewati", async () => {
    const t = makeDeps({ kampanye: [] });
    const res = await runPull({ mode: "terjadwal" }, t.deps);
    expect(res.map((r) => [r.status, r.pesan])).toEqual([
      ["dilewati", "Belum ada kampanye yang dipetakan"],
      ["dilewati", "Belum ada kampanye yang dipetakan"],
    ]);
  });

  it("error satu program tidak menghentikan yang lain; log 2 entri", async () => {
    const t = makeDeps({ active: { A: ["a1"], B: ["b1"] } });
    t.fetchDailyMeta.mockRejectedValueOnce(new MetaApiError("Token kedaluwarsa"));
    const res = await runPull({ mode: "terjadwal" }, t.deps);
    expect(res.map((r) => [r.programId, r.status])).toEqual([
      ["A", "gagal"],
      ["B", "berhasil"],
    ]);
    expect(res[0].pesan).toBe("Token kedaluwarsa");
    expect(res[0].rowsWritten).toBe(0);
    const entries = (t.appendLog.mock.calls as unknown as unknown[][])[0][0] as { programId: string; jenis: string; waktu: string; tanggalMulai: string }[];
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ programId: "A", jenis: "terjadwal", waktu: "2026-12-11T00:00:00.000Z", tanggalMulai: "2026-12-10" });
  });

  it("tanpa program aktif tetap mencatat satu entri Log", async () => {
    const t = makeDeps({ programs: [prog("C", { aktif: false })] });
    const res = await runPull({ mode: "terjadwal" }, t.deps);
    expect(res).toEqual([
      { programId: "-", status: "dilewati", pesan: "Tidak ada program aktif", rowsWritten: 0 },
    ]);
    const entries = (t.appendLog.mock.calls as unknown as unknown[][])[0][0] as { programId: string; jenis: string }[];
    expect(entries).toEqual([expect.objectContaining({ programId: "-", jenis: "terjadwal", status: "dilewati" })]);
  });

  it("manual tanpa program tidak menambah entri '-'", async () => {
    const t = makeDeps({});
    const res = await runPull({ mode: "manual", programIds: [], since: "2026-12-01", until: "2026-12-01" }, t.deps);
    expect(res).toEqual([]);
  });

  it("pesan gagal disamarkan (tanpa token/query string) di hasil dan Log", async () => {
    const t = makeDeps({ active: { A: ["a1"], B: [] } });
    t.fetchDailyMeta.mockRejectedValueOnce(
      new Error("gagal Bearer EAAB123 ke https://graph.facebook.com/v23.0/x?access_token=abc"),
    );
    const res = await runPull({ mode: "terjadwal" }, t.deps);
    expect(res[0].pesan).toBe("gagal [disembunyikan] ke https://graph.facebook.com/v23.0/x");
    const entries = (t.appendLog.mock.calls as unknown as unknown[][])[0][0] as { pesan: string }[];
    expect(entries[0].pesan).toBe(res[0].pesan);
  });

  it("kegagalan konfigurasi ('-') juga disamarkan", async () => {
    const t = makeDeps({});
    (t.deps.repo as unknown as { listPrograms: () => Promise<unknown> }).listPrograms = async () => {
      throw new Error("rusak Bearer xyz");
    };
    const res = await runPull({ mode: "terjadwal" }, t.deps);
    expect(res).toEqual([{ programId: "-", status: "gagal", pesan: "rusak [disembunyikan]", rowsWritten: 0 }]);
  });

  it("appendLog gagal tidak menghilangkan hasil", async () => {
    const t = makeDeps({});
    t.appendLog.mockRejectedValueOnce(new Error("boom"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await runPull({ mode: "terjadwal" }, t.deps);
    expect(res).toHaveLength(2);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("runPull: zona waktu akun iklan", () => {
  it("bukan Asia/Jakarta: tetap ditulis, pesan diberi peringatan", async () => {
    const t = makeDeps({});
    t.fetchAccountTimezone.mockResolvedValue("America/Los_Angeles");
    const res = await runPull({ mode: "manual", programIds: ["A"], since: "2026-12-01", until: "2026-12-01" }, t.deps);
    expect(res[0]).toMatchObject({
      status: "berhasil",
      pesan: "1 hari ditulis (Perhatian: zona waktu akun iklan America/Los_Angeles, bukan Asia/Jakarta)",
      rowsWritten: 1,
    });
    expect(t.fetchAccountTimezone).toHaveBeenCalledWith("acc-A");
    expect(writeRows).toHaveBeenCalledTimes(1);
  });

  it("gagal membaca zona waktu tidak menggagalkan program", async () => {
    const t = makeDeps({});
    t.fetchAccountTimezone.mockRejectedValue(new Error("x"));
    const res = await runPull({ mode: "manual", programIds: ["A"], since: "2026-12-01", until: "2026-12-01" }, t.deps);
    expect(res[0]).toMatchObject({ status: "berhasil", pesan: "1 hari ditulis" });
  });
});

describe("runPull: Google terputus", () => {
  it("melempar GoogleNotConnectedError bila konfigurasi tak terbaca karena token Google", async () => {
    const t = makeDeps({});
    (t.deps.repo as unknown as { listPrograms: () => Promise<unknown> }).listPrograms = async () => {
      throw new GoogleNotConnectedError();
    };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(runPull({ mode: "terjadwal" }, t.deps)).rejects.toBeInstanceOf(GoogleNotConnectedError);
    expect(t.appendLog).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("previewPull juga melempar GoogleNotConnectedError", async () => {
    const t = makeDeps({});
    (t.deps.repo as unknown as { listPrograms: () => Promise<unknown> }).listPrograms = async () => {
      throw new GoogleNotConnectedError();
    };
    await expect(
      previewPull({ mode: "manual", programIds: ["A"], since: "2026-12-01", until: "2026-12-01" }, t.deps),
    ).rejects.toBeInstanceOf(GoogleNotConnectedError);
  });
});

describe("runPull manual", () => {
  it("menulis 4 baris dan reach per bulan", async () => {
    const t = makeDeps({ now: "2026-12-03T00:00:00Z" }); // kemarin = 2026-12-02
    const res = await runPull(
      { mode: "manual", programIds: ["A"], since: "2026-11-29", until: "2026-12-02" },
      t.deps,
    );
    expect(res).toEqual([{ programId: "A", status: "berhasil", pesan: "4 hari ditulis", rowsWritten: 4 }]);
    const [, ssId, rows, reach] = writeCalls()[0];
    expect(ssId).toBe("ss-A");
    expect(rows).toHaveLength(4);
    expect([...reach.entries()]).toEqual([
      ["November 2026", 123],
      ["Desember 2026", 123],
    ]);
    const calls = (t.fetchReach.mock.calls as unknown as { since: string; until: string }[][]).map((c) => [c[0].since, c[0].until]);
    expect(calls).toEqual([
      ["2026-11-01", "2026-11-30"],
      ["2026-12-01", "2026-12-02"],
    ]);
    expect(t.fetchActiveCampaignIds).not.toHaveBeenCalled();
  });

  it("abaikan aktif; program tak dikenal gagal; tanpa kampanye dilewati", async () => {
    const t = makeDeps({ kampanye: [{ programId: "C", metaCampaignId: "c1", nama: "c" }] });
    const res = await runPull(
      { mode: "manual", programIds: ["C", "Z", "A"], since: "2026-12-01", until: "2026-12-01" },
      t.deps,
    );
    expect(res.map((r) => [r.programId, r.status, r.pesan])).toEqual([
      ["C", "berhasil", "1 hari ditulis"],
      ["Z", "gagal", "Program tidak ditemukan"],
      ["A", "dilewati", "Belum ada kampanye yang dipetakan"],
    ]);
  });

  it("slug program Metabase: pakai isian khusus, atau ID program bila kosong", async () => {
    const t = makeDeps({
      programs: [prog("A", { metabaseProgramParam: "" }), prog("B", { metabaseProgramParam: "slug-b" })],
    });
    await runPull({ mode: "manual", programIds: ["A", "B"], since: "2026-12-05", until: "2026-12-05" }, t.deps);
    const params = t.fetchDailyWeb.mock.calls.map((c) => (c[0] as unknown as { programParam: string }).programParam);
    expect(params).toEqual(["A", "slug-b"]);
  });

  it("menjumlahkan web dari beberapa kartu", async () => {
    const t = makeDeps({ programs: [prog("A", { metabaseCardIds: [701, 702] })] });
    await runPull({ mode: "manual", programIds: ["A"], since: "2026-12-05", until: "2026-12-05" }, t.deps);
    expect(t.fetchDailyWeb).toHaveBeenCalledTimes(2);
    const rows = writeCalls()[0][2];
    expect(rows[0].E).toBe(11);
  });
});

describe("previewPull", () => {
  it("mengembalikan diffCount tanpa menulis atau log", async () => {
    const t = makeDeps({});
    const res = await previewPull(
      { mode: "manual", programIds: ["A"], since: "2026-12-01", until: "2026-12-02" },
      t.deps,
    );
    expect(res).toEqual([{ programId: "A", changedCells: 7 }]);
    expect(diffCount).toHaveBeenCalledTimes(1);
    expect(writeRows).not.toHaveBeenCalled();
    expect(t.appendLog).not.toHaveBeenCalled();
  });

  it("kegagalan menghasilkan changedCells 0 dan error", async () => {
    const t = makeDeps({});
    t.fetchDailyMeta.mockRejectedValueOnce(new Error("rusak"));
    const res = await previewPull(
      { mode: "manual", programIds: ["A", "Z"], since: "2026-12-01", until: "2026-12-01" },
      t.deps,
    );
    expect(res).toEqual([
      { programId: "A", changedCells: 0, error: "rusak" },
      { programId: "Z", changedCells: 0, error: "Program tidak ditemukan" },
    ]);
  });
});
