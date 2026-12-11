import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import {
  LAPORAN_HEADER,
  LaporanRepo,
  LaporanTidakBoleh,
} from "../../../src/lib/laporan/repo";
import type { IsiLaporan } from "../../../src/lib/laporan/types";

const CFG = "cfg";
const isi: IsiLaporan = {
  ringkasan: "Ringkasan",
  temuan: [{ judul: "T1", isi: "Isi", angka: [{ label: "CPR", nilai: "Rp 1.000" }] }],
  usulan: [{ judul: "U1", alasan: "Alasan" }],
};
const input = {
  programId: "sudan",
  dari: "2026-12-01",
  sampai: "2026-12-07",
  judul: "Analisis mingguan Sudan",
  status: "siap dibahas" as const,
  isi,
};

let gw: FakeSheetsGateway;
let repo: LaporanRepo;
let clock: string;
let n: number;

beforeEach(() => {
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  clock = "2026-12-08T00:00:00.000Z";
  n = 0;
  repo = new LaporanRepo(
    gw,
    CFG,
    () => new Date(clock),
    () => (n++ === 0 ? "lap_0a1b2c3d" : `lap_${n}`),
  );
});

describe("LaporanRepo", () => {
  it("list tanpa tab Laporan → [] dan tidak membuat tab", async () => {
    expect(await repo.list()).toEqual([]);
    expect(await repo.get("x")).toBeNull();
    expect((await gw.listTabs(CFG)).map((t) => t.title)).not.toContain("Laporan");
  });

  it("create pertama membuat tab dengan judul kolom lalu menambah baris", async () => {
    const lap = await repo.create(input);
    expect(lap.id).toBe("lap_0a1b2c3d");
    expect(gw.snapshot(CFG, "Laporan")[0]).toEqual(LAPORAN_HEADER);
    const row = gw.snapshot(CFG, "Laporan")[1];
    expect(row.slice(0, 8)).toEqual([
      "lap_0a1b2c3d",
      "sudan",
      "2026-12-01",
      "2026-12-07",
      "Analisis mingguan Sudan",
      "siap dibahas",
      "2026-12-08T00:00:00.000Z",
      "2026-12-08T00:00:00.000Z",
    ]);
    expect(JSON.parse(String(row[8]))).toEqual(input.isi);
    expect(await repo.get("lap_0a1b2c3d")).toEqual(lap);
  });

  it("create kedua tidak membuat tab lagi", async () => {
    await repo.create(input);
    await repo.create(input);
    expect(gw.snapshot(CFG, "Laporan")).toHaveLength(3);
  });

  it("list memfilter program, status, dan periode persis; urut dibuat menurun", async () => {
    clock = "2026-12-08T00:00:00.000Z";
    const a = await repo.create(input);
    clock = "2026-12-09T00:00:00.000Z";
    const b = await repo.create({ ...input, programId: "lain", status: "draf" });
    clock = "2026-12-10T00:00:00.000Z";
    const c = await repo.create({ ...input, dari: "2026-12-02" });
    expect((await repo.list()).map((l) => l.id)).toEqual([c.id, b.id, a.id]);
    expect((await repo.list({ programId: "sudan" })).map((l) => l.id)).toEqual([c.id, a.id]);
    expect((await repo.list({ status: "draf" })).map((l) => l.id)).toEqual([b.id]);
    expect((await repo.list({ dari: "2026-12-01", sampai: "2026-12-07" })).map((l) => l.id)).toEqual([
      b.id,
      a.id,
    ]);
    expect(await repo.list({ sampai: "2026-12-06" })).toEqual([]);
  });

  it("baris dengan isi_json rusak dilewati list dan get → null", async () => {
    gw.seedTab(CFG, "Laporan", [
      LAPORAN_HEADER,
      ["lap_rusak", "sudan", "2026-12-01", "2026-12-07", "J", "siap dibahas", "t", "t", "{bukan json"],
    ]);
    expect(await repo.list()).toEqual([]);
    expect(await repo.get("lap_rusak")).toBeNull();
  });

  it("baris dengan bentuk, status, tanggal, atau id rusak dilewati", async () => {
    const ok = JSON.stringify(isi);
    gw.seedTab(CFG, "Laporan", [
      LAPORAN_HEADER,
      ["a", "p", "2026-12-01", "2026-12-07", "J", "draf", "t", "t", JSON.stringify({ ringkasan: "x", temuan: [] })],
      ["b", "p", "2026-12-01", "2026-12-07", "J", "aneh", "t", "t", ok],
      ["c", "p", "1/12/2026", "2026-12-07", "J", "draf", "t", "t", ok],
      ["", "p", "2026-12-01", "2026-12-07", "J", "draf", "t", "t", ok],
      ["e", "p", "2026-12-01", "2026-12-07", "J", "draf", "t", "t", ok],
    ]);
    expect((await repo.list()).map((l) => l.id)).toEqual(["e"]);
    expect(await repo.get("a")).toBeNull();
  });

  it("update oleh agen: draf → siap dibahas dan isi diganti; diubah ikut berubah; baris lain utuh", async () => {
    const x = await repo.create({ ...input, status: "draf" });
    const y = await repo.create({ ...input, judul: "Lain" });
    const before = gw.snapshot(CFG, "Laporan");
    clock = "2026-12-09T05:00:00.000Z";
    const isiBaru = { ...isi, ringkasan: "Baru" };
    const res = await repo.update(x.id, { status: "siap dibahas", isi: isiBaru }, "agen");
    expect(res).toMatchObject({
      id: x.id,
      status: "siap dibahas",
      judul: x.judul,
      dibuat: x.dibuat,
      diubah: "2026-12-09T05:00:00.000Z",
      isi: isiBaru,
    });
    const after = gw.snapshot(CFG, "Laporan");
    expect(after[0]).toEqual(before[0]);
    expect(after[2]).toEqual(before[2]);
    expect(after[1]).not.toEqual(before[1]);
    expect(await repo.get(y.id)).toEqual(y);
    expect(await repo.get(x.id)).toEqual(res);
  });

  it("update oleh agen pada laporan sudah dibahas melempar LaporanTidakBoleh dan baris tidak berubah", async () => {
    const { id } = await repo.create(input);
    await repo.update(id, { status: "sudah dibahas" }, "pemilik");
    const before = gw.snapshot(CFG, "Laporan");
    await expect(repo.update(id, { judul: "Baru" }, "agen")).rejects.toThrow(
      "Laporan sudah dibahas, tidak bisa diubah agen",
    );
    await expect(repo.update(id, { status: "draf" }, "agen")).rejects.toBeInstanceOf(
      LaporanTidakBoleh,
    );
    expect(gw.snapshot(CFG, "Laporan")).toEqual(before);
  });

  it("update oleh agen ke sudah dibahas melempar 'Perubahan status tidak diizinkan'", async () => {
    const { id } = await repo.create(input);
    const before = gw.snapshot(CFG, "Laporan");
    await expect(repo.update(id, { status: "sudah dibahas" }, "agen")).rejects.toThrow(
      "Perubahan status tidak diizinkan",
    );
    expect(gw.snapshot(CFG, "Laporan")).toEqual(before);
  });

  it("pemilik boleh mengubah apa saja, termasuk laporan sudah dibahas", async () => {
    const { id } = await repo.create(input);
    await repo.update(id, { status: "sudah dibahas" }, "pemilik");
    const res = await repo.update(id, { status: "draf", judul: "Baru" }, "pemilik");
    expect(res).toMatchObject({ status: "draf", judul: "Baru" });
  });

  it("update id tidak ada → null, juga tanpa tab", async () => {
    expect(await repo.update("tidak-ada", { judul: "x" }, "agen")).toBeNull();
    await repo.create(input);
    expect(await repo.update("tidak-ada", { judul: "x" }, "pemilik")).toBeNull();
  });

  it("isi_json setengah rusak (bentuk salah) dilewati list dan get → null", async () => {
    const mk = (id: string, isiJson: unknown) => [
      id, "p", "2026-12-01", "2026-12-07", "J", "draf", "t", "t", JSON.stringify(isiJson),
    ];
    gw.seedTab(CFG, "Laporan", [
      LAPORAN_HEADER,
      mk("a", { ringkasan: "x", temuan: [{ judul: "a" }], usulan: [] }),
      mk("b", { ringkasan: "x", temuan: [null], usulan: [] }),
      mk("c", {
        ringkasan: "x",
        temuan: [{ judul: "a", isi: "b", angka: [] }],
        usulan: [{ judul: "u", alasan: 123 }],
      }),
      mk("ok", isi),
    ]);
    expect((await repo.list()).map((l) => l.id)).toEqual(["ok"]);
    for (const id of ["a", "b", "c"]) expect(await repo.get(id)).toBeNull();
  });

  it("baris dengan tanggal tidak ada di kalender atau dari > sampai dilewati", async () => {
    const ok = JSON.stringify(isi);
    gw.seedTab(CFG, "Laporan", [
      LAPORAN_HEADER,
      ["a", "p", "2026-02-30", "2026-12-07", "J", "draf", "t", "t", ok],
      ["b", "p", "2026-12-01", "2026-13-07", "J", "draf", "t", "t", ok],
      ["c", "p", "2026-12-08", "2026-12-07", "J", "draf", "t", "t", ok],
      ["d", "p", "2026-12-07", "2026-12-07", "J", "draf", "t", "t", ok],
    ]);
    expect((await repo.list()).map((l) => l.id)).toEqual(["d"]);
    expect(await repo.get("a")).toBeNull();
    expect(await repo.get("c")).toBeNull();
  });

  it("create tetap jalan bila addTab gagal karena tab sudah dibuat permintaan lain", async () => {
    vi.spyOn(gw, "addTab").mockImplementation(async () => {
      gw.seedTab(CFG, "Laporan", [LAPORAN_HEADER]);
      throw new Error("Tab sudah ada: Laporan");
    });
    const lap = await repo.create(input);
    const snap = gw.snapshot(CFG, "Laporan");
    expect(snap).toHaveLength(2);
    expect(snap[0]).toEqual(LAPORAN_HEADER);
    expect(await repo.get(lap.id)).toEqual(lap);
  });

  it("create melempar ulang error addTab bila tab memang tidak ada", async () => {
    vi.spyOn(gw, "addTab").mockRejectedValue(new Error("kuota habis"));
    await expect(repo.create(input)).rejects.toThrow("kuota habis");
  });

  it("tab Laporan ada tanpa judul kolom → judul ditulis sebelum baris pertama", async () => {
    gw.seedTab(CFG, "Laporan", []);
    const lap = await repo.create(input);
    const snap = gw.snapshot(CFG, "Laporan");
    expect(snap[0]).toEqual(LAPORAN_HEADER);
    expect(snap[1][0]).toBe(lap.id);
    expect(snap).toHaveLength(2);
  });
});
