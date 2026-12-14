import { describe, expect, it } from "vitest";
import { KONTEN_HEADER, KontenRepo } from "../../../src/lib/konten/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import type { Konten } from "../../../src/lib/konten/types";

const k = (id: string, tugasId: string): Konten => ({
  id, tugasId, versi: 1, ukuran: "1080x1920", driveFileId: "f1", namaFile: "v1-1080x1920-1.png",
  tautanDesain: "", fotoDipakai: ["a.jpg", "b.jpg"], teksUtama: "T\nbaris", judul: "J", deskripsi: "", cta: "C",
  dibuat: "2026-12-11T00:00:00.000Z",
  media: "gambar", sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "",
});
const kv = (id: string, tugasId: string): Konten => ({
  ...k(id, tugasId), media: "video", namaFile: "v1-1080x1920.mp4", fotoDipakai: [], sampulFileId: "s1", narasiFileId: "n1",
  kataFileId: "w1", storyboardId: "sb_1", durasi: 32.5, musik: "tenang.mp3", suara: "Aoede",
});

describe("KontenRepo", () => {
  it("header persis", () => {
    expect(KONTEN_HEADER.join(",")).toBe(
      "id,tugas_id,versi,ukuran,drive_file_id,nama_file,tautan_desain,foto_dipakai,teks_utama,judul,deskripsi,cta,dibuat,media,sampul_file_id,narasi_file_id,kata_file_id,storyboard_id,durasi,musik,suara",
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
  it("baris 13 kolom lama terbaca sebagai gambar", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab("cfg", "Konten", [
      KONTEN_HEADER.slice(0, 13),
      ["knt_old", "t1", 1, "1080x1080", "f", "n.png", "", "a.jpg", "T", "J", "", "C", "2026-12-01T00:00:00.000Z"],
    ]);
    const r = await new KontenRepo(gw, "cfg").list({ tugasId: "t1" });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ media: "gambar", durasi: 0, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", musik: "", suara: "" });
  });
  it("baris video bolak-balik utuh; media/durasi tak valid menjadi gambar/0", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab("cfg", "Program", [["id"]]);
    const repo = new KontenRepo(gw, "cfg");
    await repo.appendMany([kv("knt_v", "t1")]);
    expect(await repo.list({ tugasId: "t1" })).toEqual([kv("knt_v", "t1")]);
    gw.seedTab("cfg", "Konten", [
      KONTEN_HEADER,
      ["knt_x", "t2", 1, "1080x1920", "f", "n", "", "", "", "", "", "", "d", "film", "", "", "", "", "abc", "", ""],
    ]);
    const r = await repo.list({ tugasId: "t2" });
    expect(r[0]).toMatchObject({ media: "gambar", durasi: 0 });
  });
});
