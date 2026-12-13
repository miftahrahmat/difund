import { describe, expect, it } from "vitest";
import { PERUBAHAN_HEADER, PERUBAHAN_TAB, PerubahanRepo } from "../../../src/lib/perubahan/repo";
import type { PerubahanAgen } from "../../../src/lib/perubahan/types";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";

const CFG = "cfg";
const dasar: Omit<PerubahanAgen, "id" | "waktu" | "dibatalkanPada"> = {
  programId: "sudan", jenis: "jeda", level: "ad", targetId: "999", namaTarget: "Iklan A",
  sebelum: "ACTIVE", sesudah: "PAUSED", alasan: "CPA tinggi", status: "berhasil", pesan: "",
};

function siapkan() {
  const gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 11, 13, 0, 0, tick++));
  return { gw, repo: new PerubahanRepo(gw, CFG, now) };
}

describe("PerubahanRepo", () => {
  it("header persis", () => {
    expect(PERUBAHAN_TAB).toBe("PerubahanAgen");
    expect(PERUBAHAN_HEADER.join(",")).toBe(
      "id,program_id,waktu,jenis,level,target_id,nama_target,sebelum,sesudah,alasan,status,pesan,dibatalkan_pada",
    );
  });

  it("tambah membuat tab, id prb_ + 8 hex, waktu ISO; get membacanya", async () => {
    const { gw, repo } = siapkan();
    expect(await repo.list()).toEqual([]);
    const p = await repo.tambah(dasar);
    expect(p.id).toMatch(/^prb_[0-9a-f]{8}$/);
    expect(p).toMatchObject({ ...dasar, waktu: "2026-12-13T00:00:00.000Z", dibatalkanPada: "" });
    expect(gw.snapshot(CFG, PERUBAHAN_TAB)[0]).toEqual(PERUBAHAN_HEADER);
    expect(await repo.get(p.id)).toEqual(p);
    expect(await repo.get("prb_hilang")).toBeNull();
  });

  it("list: terbaru dulu, filter program dan sejak (inklusif)", async () => {
    const { repo } = siapkan();
    const a = await repo.tambah(dasar);
    const b = await repo.tambah({ ...dasar, programId: "lain" });
    const c = await repo.tambah({ ...dasar, jenis: "anggaran", level: "adset", sebelum: "300000", sesudah: "360000" });
    expect((await repo.list()).map((x) => x.id)).toEqual([c.id, b.id, a.id]);
    expect((await repo.list({ programId: "sudan" })).map((x) => x.id)).toEqual([c.id, a.id]);
    expect((await repo.list({ sejak: b.waktu })).map((x) => x.id)).toEqual([c.id, b.id]);
    expect((await repo.list({ programId: "sudan", sejak: b.waktu })).map((x) => x.id)).toEqual([c.id]);
    expect(await repo.list({ sejak: "2027-01-01T00:00:00.000Z" })).toEqual([]);
  });

  it("ubah: id tak ada → null; patch status/pesan, field lain tetap", async () => {
    const { repo } = siapkan();
    expect(await repo.ubah("prb_hilang", { status: "dibatalkan" })).toBeNull();
    const p = await repo.tambah(dasar);
    const u = await repo.ubah(p.id, { status: "dibatalkan", pesan: "Dibatalkan pemilik" });
    expect(u).toEqual({ ...p, status: "dibatalkan", pesan: "Dibatalkan pemilik" });
    expect(await repo.ubah(p.id, { pesan: "x" })).toMatchObject({ status: "dibatalkan", pesan: "x" });
    expect(await repo.get(p.id)).toMatchObject({ status: "dibatalkan", pesan: "x" });
  });

  it("dibatalkanPada: ditulis di kolom terakhir dan terbaca lagi", async () => {
    const { gw, repo } = siapkan();
    const p = await repo.tambah(dasar);
    const u = await repo.ubah(p.id, { status: "dibatalkan", dibatalkanPada: "2026-12-14T05:00:00.000Z" });
    expect(u).toEqual({ ...p, status: "dibatalkan", dibatalkanPada: "2026-12-14T05:00:00.000Z" });
    expect(await repo.get(p.id)).toEqual(u);
    const baris = gw.snapshot(CFG, PERUBAHAN_TAB)[1];
    expect(baris).toHaveLength(13);
    expect(baris[12]).toBe("2026-12-14T05:00:00.000Z");
    expect(baris.slice(0, 3)).toEqual([p.id, "sudan", p.waktu]);
  });

  it("baris lama 12 kolom (tanpa dibatalkan_pada) terbaca dengan dibatalkanPada kosong", async () => {
    const { gw, repo } = siapkan();
    gw.seedTab(CFG, PERUBAHAN_TAB, [
      PERUBAHAN_HEADER.slice(0, 12),
      ["prb_lama", "sudan", "2026-12-10T00:00:00.000Z", "jeda", "ad", "1", "n", "ACTIVE", "PAUSED", "r", "dibatalkan", ""],
    ]);
    expect(await repo.get("prb_lama")).toMatchObject({ status: "dibatalkan", dibatalkanPada: "" });
    // Tulisan berikutnya melebarkan header lama.
    await repo.tambah(dasar);
    expect(gw.snapshot(CFG, PERUBAHAN_TAB)[0]).toEqual(PERUBAHAN_HEADER);
  });

  it("baris rusak (jenis/level/status tak dikenal, id kosong) dilewati", async () => {
    const { gw, repo } = siapkan();
    const ok = await repo.tambah(dasar);
    await gw.appendRows(CFG, PERUBAHAN_TAB, [
      ["prb_1", "sudan", "2026-12-14T00:00:00.000Z", "hapus", "ad", "1", "n", "a", "b", "r", "berhasil", ""],
      ["prb_2", "sudan", "2026-12-14T00:00:00.000Z", "jeda", "akun", "1", "n", "a", "b", "r", "berhasil", ""],
      ["prb_3", "sudan", "2026-12-14T00:00:00.000Z", "jeda", "ad", "1", "n", "a", "b", "r", "aneh", ""],
      ["", "sudan", "2026-12-14T00:00:00.000Z", "jeda", "ad", "1", "n", "a", "b", "r", "berhasil", ""],
    ]);
    expect((await repo.list()).map((x) => x.id)).toEqual([ok.id]);
    expect(await repo.get("prb_1")).toBeNull();
    expect(await repo.ubah("prb_3", { status: "gagal" })).toBeNull();
  });
});
