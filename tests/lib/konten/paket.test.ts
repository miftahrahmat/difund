import { describe, expect, it } from "vitest";
import { susunPaket, susunPaketVideo } from "../../../src/lib/konten/paket";
import type { Konten } from "../../../src/lib/konten/types";

const k = (o: Partial<Konten>): Konten => ({
  id: "knt_1", tugasId: "t1", versi: 1, ukuran: "1080x1080", driveFileId: "f1", namaFile: "v1-1080x1080-1.png",
  tautanDesain: "", fotoDipakai: [], teksUtama: "T", judul: "J", deskripsi: "D", cta: "C", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "",
  dibuat: "2026-12-11T00:00:00.000Z", ...o,
});
const tautan = (id: string) => `https://x/${id}`;

describe("susunPaket", () => {
  it("daftar kosong menghasilkan []", () => {
    expect(susunPaket([], tautan)).toEqual([]);
  });
  it("mengelompokkan per versi, terbaru dulu", () => {
    const r = susunPaket([k({ id: "a", versi: 1 }), k({ id: "b", versi: 2 }), k({ id: "c", versi: 2, namaFile: "v2-1080x1920-1.png" })], tautan);
    expect(r.map((v) => v.versi)).toEqual([2, 1]);
    expect(r[0].gambar).toHaveLength(2);
  });
  it("gambar urut menurut namaFile dan url dari fungsi tautan", () => {
    const r = susunPaket([
      k({ id: "a", versi: 1, namaFile: "v1-b.png", driveFileId: "fb" }),
      k({ id: "b", versi: 1, namaFile: "v1-a.png", driveFileId: "fa" }),
    ], tautan);
    expect(r[0].gambar.map((g) => g.namaFile)).toEqual(["v1-a.png", "v1-b.png"]);
    expect(r[0].gambar.map((g) => g.url)).toEqual(["https://x/fa", "https://x/fb"]);
  });
  it("teks dan fotoDipakai dari baris pertama versi itu", () => {
    const r = susunPaket([
      k({ id: "a", versi: 3, teksUtama: "Utama", judul: "Jd", deskripsi: "Ds", cta: "Ct", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", fotoDipakai: ["x.jpg"] }),
      k({ id: "b", versi: 3, teksUtama: "Lain", fotoDipakai: ["y.jpg"], namaFile: "z.png" }),
    ], tautan);
    expect(r[0].teks).toEqual({ utama: "Utama", judul: "Jd", deskripsi: "Ds", cta: "Ct" });
    expect(r[0].fotoDipakai).toEqual(["x.jpg"]);
    expect(r[0].dibuat).toBe("2026-12-11T00:00:00.000Z");
  });
  it("tautanDesain unik dan tidak kosong", () => {
    const r = susunPaket([
      k({ id: "a", tautanDesain: "https://canva/1" }),
      k({ id: "b", tautanDesain: "https://canva/1", namaFile: "b.png" }),
      k({ id: "c", tautanDesain: "", namaFile: "c.png" }),
      k({ id: "d", tautanDesain: "https://canva/2", namaFile: "d.png" }),
    ], tautan);
    expect(r[0].tautanDesain).toEqual(["https://canva/1", "https://canva/2"]);
  });
});

import { pilihBriefAsal } from "../../../src/lib/konten/paket";

describe("pilihBriefAsal", () => {
  const induk = { judul: "Induk", isi: "isi induk" };
  it("memakai hasil sub-tugas brief saudara", () => {
    expect(
      pilihBriefAsal(induk, [
        { jenis: "copy", judul: "Copy", isi: "c", hasil: "hc" },
        { jenis: "brief", judul: "Brief", isi: "b", hasil: "hasil brief" },
      ]),
    ).toEqual({ judul: "Brief", isi: "hasil brief" });
  });
  it("jatuh ke isi brief bila hasil kosong", () => {
    expect(pilihBriefAsal(induk, [{ jenis: "brief", judul: "Brief", isi: "b", hasil: "" }])).toEqual({ judul: "Brief", isi: "b" });
  });
  it("tanpa sub-tugas brief memakai induk", () => {
    expect(pilihBriefAsal(induk, [{ jenis: "copy", judul: "Copy", isi: "c" }])).toEqual(induk);
  });
  it("tanpa induk dan brief menghasilkan null", () => {
    expect(pilihBriefAsal(null, [])).toBeNull();
  });
});

describe("susunPaketVideo", () => {
  const video = (o: Partial<Konten>): Konten =>
    k({ media: "video", ukuran: "1080x1920", namaFile: "v1-1080x1920.mp4", sampulFileId: "cov", durasi: 30, musik: "mixkit-614", suara: "Speko Gemini Aoede", ...o });
  const url = (id: string) => `https://v/${id}`;
  const img = (id: string) => `https://i/${id}`;
  const judul = (id: string) => (id === "mixkit-614" ? "Silent Descent (Mixkit)" : id);

  it("hanya baris video, versi terbaru dulu; susunPaket mengabaikan video", () => {
    const baris = [
      k({ id: "g1", versi: 1 }),
      video({ id: "v1", versi: 1, driveFileId: "m1" }),
      video({ id: "v2", versi: 2, driveFileId: "m2", fotoDipakai: ["a.jpg"] }),
    ];
    const r = susunPaketVideo(baris, url, img, judul);
    expect(r.map((v) => v.versi)).toEqual([2, 1]);
    expect(r[0]).toMatchObject({
      url: "https://v/m2", urlSampul: "https://i/cov", durasi: 30, musik: "Silent Descent (Mixkit)",
      suara: "Speko Gemini Aoede", driveFileId: "m2", fotoDipakai: ["a.jpg"],
      teks: { utama: "T", judul: "J", deskripsi: "D", cta: "C" },
    });
    expect(susunPaket(baris, img).map((v) => v.versi)).toEqual([1]);
    expect(susunPaket(baris, img)[0].gambar.map((g) => g.id)).toEqual(["g1"]);
  });
  it("id musik tidak dikenal ditampilkan apa adanya", () => {
    expect(susunPaketVideo([video({ musik: "mixkit-lama" })], url, img, judul)[0].musik).toBe("mixkit-lama");
  });
});
