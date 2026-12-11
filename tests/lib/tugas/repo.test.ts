import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import {
  KeputusanRepo,
  RiwayatRepo,
  TugasRepo,
  KEPUTUSAN_HEADER,
  TUGAS_HEADER,
} from "../../../src/lib/tugas/repo";
import type { RencanaTugas } from "../../../src/lib/tugas/types";

const CFG = "cfg";
const rencana: RencanaTugas[] = [
  { jenis: "konten gambar", peran: "desainer", judul: "Tiga gambar usia 35–54" },
  { jenis: "copy", peran: "copywriter", judul: "Copy iklan" },
];
const kepInput = {
  rapatId: "rpt1",
  rapatJudul: "Rapat Senin",
  programId: "sudan",
  laporanId: "lap_1",
  teks: "Tambah konten usia 35–54",
  kutipan: "kutipan",
  rencana,
  status: "usulan" as const,
  oleh: "agen" as const,
};

let gw: FakeSheetsGateway;
let clock: string;
const now = () => new Date(clock);

beforeEach(() => {
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  clock = "2026-12-08T00:00:00.000Z";
});

describe("KeputusanRepo", () => {
  it("create lalu list({ rapatId }) mengembalikan keputusan itu dengan rencana utuh", async () => {
    const repo = new KeputusanRepo(gw, CFG, now);
    const k = await repo.create(kepInput);
    expect(k.id).toMatch(/^kep_[0-9a-f]{8}$/);
    expect(gw.snapshot(CFG, "Keputusan")[0]).toEqual(KEPUTUSAN_HEADER);
    const hasil = await repo.list({ rapatId: "rpt1" });
    expect(hasil).toEqual([k]);
    expect(hasil[0].rencana).toEqual(rencana);
    expect(await repo.list({ rapatId: "lain" })).toEqual([]);
    expect(await repo.get(k.id)).toEqual(k);
  });

  it("rencana_json rusak, status tak dikenal, atau id kosong → baris dilewati, get → null", async () => {
    const repo = new KeputusanRepo(gw, CFG, now, () => "kep_00000001");
    await repo.create(kepInput);
    const baik = gw.snapshot(CFG, "Keputusan")[1];
    const ubah = (i: number, v: string) => baik.map((c, j) => (j === i ? v : c));
    gw.seedTab(CFG, "Keputusan", [
      KEPUTUSAN_HEADER,
      baik,
      ubah(0, "kep_rusak1").map((c, j) => (j === 7 ? "{bukan json" : c)),
      ubah(0, "kep_rusak2").map((c, j) => (j === 7 ? '[{"jenis":"ngawur","peran":"desainer","judul":"x"}]' : c)),
      ubah(0, "kep_rusak3").map((c, j) => (j === 7 ? '{"a":1}' : c)),
      ubah(0, "kep_rusak4").map((c, j) => (j === 8 ? "entah" : c)),
      ubah(0, ""),
    ]);
    expect((await repo.list()).map((k) => k.id)).toEqual(["kep_00000001"]);
    expect(await repo.get("kep_rusak1")).toBeNull();
    expect(await repo.get("kep_rusak4")).toBeNull();
  });

  it("update mengubah status dan diubah, baris lain utuh", async () => {
    const repo = new KeputusanRepo(gw, CFG, now);
    const a = await repo.create(kepInput);
    const b = await repo.create({ ...kepInput, teks: "lain" });
    clock = "2026-12-09T00:00:00.000Z";
    const u = await repo.update(b.id, { status: "dikonfirmasi" });
    expect(u?.status).toBe("dikonfirmasi");
    expect(u?.diubah).toBe(clock);
    expect(u?.dibuat).toBe(a.dibuat);
    expect(await repo.get(a.id)).toEqual(a);
    expect(await repo.update("kep_tidakada", { status: "ditolak" })).toBeNull();
  });
});

describe("TugasRepo", () => {
  const baru = (judul: string) => ({
    keputusanId: "kep_1",
    indukId: "",
    programId: "sudan",
    jenis: "copy" as const,
    peran: "copywriter" as const,
    judul,
    isi: "",
  });

  it("createMany 3 tugas → satu panggilan appendRows, id tgs_ 8 hex, status antre", async () => {
    const repo = new TugasRepo(gw, CFG, now);
    const spy = vi.spyOn(gw, "appendRows");
    const hasil = await repo.createMany([baru("a"), baru("b"), baru("c")]);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(hasil).toHaveLength(3);
    for (const t of hasil) {
      expect(t.id).toMatch(/^tgs_[0-9a-f]{8}$/);
      expect(t.status).toBe("antre");
    }
    expect(new Set(hasil.map((t) => t.id)).size).toBe(3);
    expect(gw.snapshot(CFG, "Tugas")[0]).toEqual(TUGAS_HEADER);
    expect(gw.snapshot(CFG, "Tugas")).toHaveLength(4);
  });

  it("list({ status: ['antre','revisi'] }) hanya mengembalikan status itu", async () => {
    const repo = new TugasRepo(gw, CFG, now);
    const [a, b, c] = await repo.createMany([baru("a"), baru("b"), baru("c")]);
    await repo.update(b.id, { status: "revisi" });
    await repo.update(c.id, { status: "disetujui" });
    const hasil = await repo.list({ status: ["antre", "revisi"] });
    expect(hasil.map((t) => t.id)).toEqual([a.id, b.id]);
    expect((await repo.list({ keputusanId: "kep_1", indukId: "" })).length).toBe(3);
  });

  it("baris dengan jenis/peran/status tak dikenal dilewati", async () => {
    const repo = new TugasRepo(gw, CFG, now);
    const [t] = await repo.createMany([baru("a")]);
    const baik = gw.snapshot(CFG, "Tugas")[1];
    const ubah = (i: number, v: string) => baik.map((c, j) => (j === i ? v : j === 0 ? `tgs_x${i}` : c));
    gw.seedTab(CFG, "Tugas", [TUGAS_HEADER, baik, ubah(4, "ngawur"), ubah(5, "tukang"), ubah(8, "selesai")]);
    expect((await repo.list()).map((x) => x.id)).toEqual([t.id]);
    expect(await repo.get("tgs_x4")).toBeNull();
  });

  it("update menulis tepat satu baris yang benar dan memperbarui diubah", async () => {
    const repo = new TugasRepo(gw, CFG, now);
    const [a, b, c] = await repo.createMany([baru("a"), baru("b"), baru("c")]);
    const sebelum = gw.snapshot(CFG, "Tugas");
    clock = "2026-12-09T00:00:00.000Z";
    const u = await repo.update(b.id, { status: "dikerjakan", hasil: "hasil" });
    expect(u?.diubah).toBe(clock);
    const sesudah = gw.snapshot(CFG, "Tugas");
    expect(sesudah[1]).toEqual(sebelum[1]);
    expect(sesudah[3]).toEqual(sebelum[3]);
    expect(sesudah[2][8]).toBe("dikerjakan");
    expect(sesudah[2][9]).toBe("hasil");
    expect(sesudah[2][12]).toBe(clock);
    expect((await repo.get(a.id))?.status).toBe("antre");
    expect((await repo.get(c.id))?.status).toBe("antre");
    expect(await repo.update("tgs_tidakada", { status: "revisi" })).toBeNull();
  });
});

describe("RiwayatRepo", () => {
  it("append lalu list({ objekId: [a, b] }) urut menurut waktu", async () => {
    const repo = new RiwayatRepo(gw, CFG);
    const e = (waktu: string, objekId: string) => ({
      waktu,
      objek: "tugas" as const,
      objekId,
      dari: "antre",
      ke: "dikerjakan",
      pelaku: "desainer" as const,
      catatan: "",
    });
    expect(await repo.list()).toEqual([]);
    await repo.append([e("2026-12-08T03:00:00Z", "a"), e("2026-12-08T01:00:00Z", "c")]);
    await repo.append([e("2026-12-08T02:00:00Z", "b")]);
    const hasil = await repo.list({ objekId: ["a", "b"] });
    expect(hasil.map((r) => r.objekId)).toEqual(["b", "a"]);
    expect((await repo.list()).map((r) => r.objekId)).toEqual(["c", "b", "a"]);
  });
});
