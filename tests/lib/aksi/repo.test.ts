import { describe, expect, it } from "vitest";
import { AKSI_HEADER, AKSI_TAB, AksiRepo } from "../../../src/lib/aksi/repo";
import type { RincianJeda } from "../../../src/lib/aksi/types";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";

const CFG = "cfg";
const jeda: RincianJeda = { level: "adset", targetId: "123", alasan: "CPA tinggi" };

function siapkan() {
  const gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 11, 12, 0, 0, tick++));
  return { gw, repo: new AksiRepo(gw, CFG, now) };
}

describe("AksiRepo", () => {
  it("header persis", () => {
    expect(AKSI_TAB).toBe("AksiMeta");
    expect(AKSI_HEADER.join(",")).toBe("id,tugas_id,program_id,jenis,rincian_json,meta_json,status,pesan,dibuat,diubah");
  });

  it("tab kosong → null; simpanRencana membuat tab dan baris, id aks_ + 8 hex", async () => {
    const { gw, repo } = siapkan();
    expect(await repo.getByTugas("t1")).toBeNull();
    const a = await repo.simpanRencana({ tugasId: "t1", programId: "sudan", jenis: "jeda iklan", rincian: jeda });
    expect(a.id).toMatch(/^aks_[0-9a-f]{8}$/);
    expect(a).toMatchObject({ tugasId: "t1", programId: "sudan", jenis: "jeda iklan", rincian: jeda, meta: {}, status: "rencana", pesan: "" });
    expect(gw.snapshot(CFG, AKSI_TAB)[0]).toEqual(AKSI_HEADER);
    expect(await repo.getByTugas("t1")).toEqual(a);
  });

  it("simpanRencana dua kali untuk tugas yang sama → satu baris, id tetap, status rencana, meta kosong", async () => {
    const { gw, repo } = siapkan();
    await repo.simpanRencana({ tugasId: "t0", programId: "sudan", jenis: "jeda iklan", rincian: jeda });
    const a = await repo.simpanRencana({ tugasId: "t1", programId: "sudan", jenis: "jeda iklan", rincian: jeda });
    const u = await repo.ubah(a.id, { status: "gagal", pesan: "Meta API: x", meta: { hashFeed: "h1" } });
    expect(u).toMatchObject({ status: "gagal", pesan: "Meta API: x", meta: { hashFeed: "h1" } });
    const baru = { ...jeda, alasan: "alasan baru" };
    const b = await repo.simpanRencana({ tugasId: "t1", programId: "sudan", jenis: "jeda iklan", rincian: baru });
    expect(b.id).toBe(a.id);
    expect(b.dibuat).toBe(a.dibuat);
    expect(b.diubah > a.diubah).toBe(true);
    expect(b).toMatchObject({ status: "rencana", meta: {}, pesan: "", rincian: baru });
    expect(gw.snapshot(CFG, AKSI_TAB)).toHaveLength(3);
    expect(await repo.getByTugas("t1")).toEqual(b);
    expect((await repo.getByTugas("t0"))!.tugasId).toBe("t0");
  });

  it("ubah: id tak ada → null; patch sebagian mempertahankan field lain", async () => {
    const { repo } = siapkan();
    expect(await repo.ubah("aks_hilang", { status: "diproses" })).toBeNull();
    const a = await repo.simpanRencana({ tugasId: "t1", programId: "sudan", jenis: "jeda iklan", rincian: jeda });
    await repo.ubah(a.id, { meta: { hashFeed: "h1", hashStory: "h2" } });
    const b = await repo.ubah(a.id, { status: "disiapkan" });
    expect(b).toMatchObject({ status: "disiapkan", meta: { hashFeed: "h1", hashStory: "h2" }, rincian: jeda });
    expect(await repo.getByTugas("t1")).toEqual(b);
  });

  it("baris dengan rincian_json rusak diabaikan saat dibaca", async () => {
    const { gw, repo } = siapkan();
    gw.seedTab(CFG, AKSI_TAB, [
      AKSI_HEADER,
      ["aks_00000001", "t1", "sudan", "jeda iklan", "{rusak", "{}", "rencana", "", "2026-12-12T00:00:00.000Z", "2026-12-12T00:00:00.000Z"],
      ["aks_00000002", "t2", "sudan", "jeda ikla", JSON.stringify(jeda), "{}", "rencana", "", "x", "x"],
      ["aks_00000003", "t3", "sudan", "jeda iklan", JSON.stringify(jeda), "{}", "rencana", "", "x", "x"],
    ]);
    expect(await repo.getByTugas("t1")).toBeNull();
    expect(await repo.getByTugas("t2")).toBeNull();
    expect((await repo.getByTugas("t3"))!.id).toBe("aks_00000003");
    // kiriman ulang menimpa baris rusak yang sama, bukan menambah baris
    const a = await repo.simpanRencana({ tugasId: "t1", programId: "sudan", jenis: "jeda iklan", rincian: jeda });
    expect(a.id).toBe("aks_00000001");
    expect(gw.snapshot(CFG, AKSI_TAB)).toHaveLength(4);
  });

  it("list: semua aksi yang terbaca, bisa disaring per program; baris rusak dilewati", async () => {
    const { gw, repo } = siapkan();
    expect(await repo.list()).toEqual([]);
    const a = await repo.simpanRencana({ tugasId: "t1", programId: "sudan", jenis: "jeda iklan", rincian: jeda });
    const b = await repo.simpanRencana({ tugasId: "t2", programId: "gaza", jenis: "jeda iklan", rincian: jeda });
    gw.seedTab(CFG, AKSI_TAB, [
      ...gw.snapshot(CFG, AKSI_TAB),
      ["aks_rusak", "t3", "sudan", "jeda iklan", "{rusak", "{}", "rencana", "", "x", "x"],
    ]);
    expect(await repo.list()).toEqual([a, b]);
    expect(await repo.list({ programId: "sudan" })).toEqual([a]);
    expect(await repo.list({ programId: "lain" })).toEqual([]);
  });
});
