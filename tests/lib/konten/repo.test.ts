import { describe, expect, it } from "vitest";
import { KONTEN_HEADER, KontenRepo } from "../../../src/lib/konten/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import type { Konten } from "../../../src/lib/konten/types";

const k = (id: string, tugasId: string): Konten => ({
  id, tugasId, versi: 1, ukuran: "1080x1920", driveFileId: "f1", namaFile: "v1-1080x1920-1.png",
  tautanDesain: "", fotoDipakai: ["a.jpg", "b.jpg"], teksUtama: "T\nbaris", judul: "J", deskripsi: "", cta: "C",
  dibuat: "2026-12-11T00:00:00.000Z",
});

describe("KontenRepo", () => {
  it("header persis", () => {
    expect(KONTEN_HEADER.join(",")).toBe(
      "id,tugas_id,versi,ukuran,drive_file_id,nama_file,tautan_desain,foto_dipakai,teks_utama,judul,deskripsi,cta,dibuat",
    );
  });
  it("membuat tab saat penulisan pertama dan list memfilter tugasId", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab("cfg", "Program", [["id"]]);
    const repo = new KontenRepo(gw, "cfg");
    expect(await repo.list({ tugasId: "t1" })).toEqual([]);
    await repo.appendMany([k("knt_1", "t1"), k("knt_2", "t2")]);
    expect(gw.snapshot("cfg", "Konten")[0]).toEqual(KONTEN_HEADER);
    const r = await repo.list({ tugasId: "t1" });
    expect(r).toEqual([k("knt_1", "t1")]);
  });
});
