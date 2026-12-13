import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDriveGateway } from "../../../src/lib/drive/fakeGateway";
import { IzinDriveKurang } from "../../../src/lib/drive/gateway";
import { resetFolderCacheForTests } from "../../../src/lib/drive/folder";
import { AksiRepo } from "../../../src/lib/aksi/repo";
import { KontenRepo } from "../../../src/lib/konten/repo";
import { simpanKonten } from "../../../src/lib/konten/simpan";
import type { KontenAgenInput } from "../../../src/lib/konten/schema";
import { LaporanRepo } from "../../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { AlurTidakBoleh, type Repos } from "../../../src/lib/tugas/alur";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../../src/lib/tugas/repo";
import type { JenisTugas, TugasStatus } from "../../../src/lib/tugas/types";
import { png, respons } from "./gambarUji";

const CFG = "cfg";
let gw: FakeSheetsGateway;
let r: Repos;
let drive: ReturnType<typeof createFakeDriveGateway>;

const input = (): KontenAgenInput => ({
  gambar: [
    { urlEkspor: "https://export-download.canva.com/a.png", ukuran: "1080x1080", tautanDesain: "" },
    { urlEkspor: "https://export-download.canva.com/b.png", ukuran: "1080x1920", tautanDesain: "" },
  ],
  teks: { utama: "Utama", judul: "Judul", deskripsi: "", cta: "Donasi" },
  fotoDipakai: ["x.jpg"],
});
const fetchOk = () =>
  vi.fn(async (u: string) =>
    respons(String(u).endsWith("a.png") ? png(1080, 1080) : png(1080, 1920)),
  ) as unknown as typeof fetch;

async function tugas(jenis: JenisTugas = "konten gambar", status: TugasStatus = "dikerjakan") {
  const [t] = await r.tugas.createMany([
    { keputusanId: "k", indukId: "", programId: "sudan", jenis, peran: "desainer", judul: "J", isi: "", status },
  ]);
  return t;
}

beforeEach(() => {
  resetFolderCacheForTests();
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  drive = createFakeDriveGateway();
  r = {
    keputusan: new KeputusanRepo(gw, CFG),
    tugas: new TugasRepo(gw, CFG),
    riwayat: new RiwayatRepo(gw, CFG),
    laporan: new LaporanRepo(gw, CFG),
    konten: new KontenRepo(gw, CFG),
    aksi: new AksiRepo(gw, CFG),
  };
});

describe("simpanKonten", () => {
  it("tugas tak ada -> null", async () => {
    expect(await simpanKonten({ repos: r, drive, fetchImpl: fetchOk() }, "nope", input())).toBeNull();
  });
  it("jenis copy ditolak", async () => {
    const t = await tugas("copy");
    await expect(simpanKonten({ repos: r, drive }, t.id, input())).rejects.toThrow(
      new AlurTidakBoleh("Hanya tugas konten gambar yang bisa menerima gambar"),
    );
  });
  it("status menunggu persetujuan ditolak", async () => {
    const t = await tugas("konten gambar", "menunggu persetujuan");
    await expect(simpanKonten({ repos: r, drive }, t.id, input())).rejects.toThrow(
      "Tugas sedang menunggu atau sudah selesai, tidak bisa diubah agen",
    );
  });
  it("copy saudara belum disetujui: ditolak tanpa unggah; setelah disetujui berhasil", async () => {
    const [c] = await r.tugas.createMany([
      { keputusanId: "k", indukId: "", programId: "sudan", jenis: "copy", peran: "copywriter", judul: "C", isi: "", status: "menunggu persetujuan" },
    ]);
    const t = await tugas();
    const f = fetchOk();
    await expect(simpanKonten({ repos: r, drive, fetchImpl: f }, t.id, input())).rejects.toThrow(
      "Copy belum disetujui pemilik",
    );
    expect(f).not.toHaveBeenCalled();
    await r.tugas.update(c.id, { status: "disetujui" });
    expect((await simpanKonten({ repos: r, drive, fetchImpl: f }, t.id, input()))!.versi).toBe(1);
  });
  it("gambar kedua gagal: tidak ada unggah maupun append", async () => {
    const t = await tugas();
    const unggah = vi.spyOn(drive, "unggah");
    const append = vi.spyOn(r.konten, "appendMany");
    const f = vi.fn(async (u: string) =>
      String(u).endsWith("a.png") ? respons(png(1080, 1080)) : new Response("", { status: 403 }),
    ) as unknown as typeof fetch;
    await expect(simpanKonten({ repos: r, drive, fetchImpl: f }, t.id, input())).rejects.toThrow("403");
    expect(unggah).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
  });
  it("unggah gagal pada gambar kedua: galat terbungkus dan tanpa appendMany", async () => {
    const t = await tugas();
    const asli = drive.unggah.bind(drive);
    let n = 0;
    vi.spyOn(drive, "unggah").mockImplementation(async (b) => {
      if (++n === 2) throw new Error("kuota habis");
      return asli(b);
    });
    const append = vi.spyOn(r.konten, "appendMany");
    await expect(simpanKonten({ repos: r, drive, fetchImpl: fetchOk() }, t.id, input())).rejects.toThrow(
      "Gagal menyimpan konten versi 1: kuota habis. Berkas yang sudah terunggah mungkin tertinggal di Drive; kirim ulang untuk membuat versi baru.",
    );
    expect(append).not.toHaveBeenCalled();
  });
  it("galat izin Google diteruskan apa adanya", async () => {
    const t = await tugas();
    const e = new IzinDriveKurang();
    vi.spyOn(drive, "unggah").mockRejectedValue(e);
    await expect(simpanKonten({ repos: r, drive, fetchImpl: fetchOk() }, t.id, input())).rejects.toBe(e);
  });
  it("dua gambar sah menjadi versi 1 di folder yang benar", async () => {
    const t = await tugas();
    const unggah = vi.spyOn(drive, "unggah");
    const hasil = await simpanKonten({ repos: r, drive, fetchImpl: fetchOk() }, t.id, input());
    expect(hasil!.versi).toBe(1);
    expect(hasil!.konten.map((k) => k.namaFile)).toEqual(["v1-1080x1080-1.png", "v1-1080x1920-2.png"]);
    const folderId = unggah.mock.calls[0][0].indukId;
    expect(unggah.mock.calls[1][0].indukId).toBe(folderId);
    expect(await drive.cariAtauBuatFolder(t.id, await drive.cariAtauBuatFolder("sudan", await drive.cariAtauBuatFolder("Konten", await drive.cariAtauBuatFolder("Difund", "root"))))).toBe(folderId);
    const simpan = await r.konten.list({ tugasId: t.id });
    expect(simpan).toHaveLength(2);
    expect(simpan.every((k) => k.teksUtama === "Utama" && k.judul === "Judul" && k.cta === "Donasi")).toBe(true);
    expect(simpan[0].fotoDipakai).toEqual(["x.jpg"]);
  });
  it("sudah ada versi 2 -> versi 3", async () => {
    const t = await tugas();
    const f = fetchOk();
    await simpanKonten({ repos: r, drive, fetchImpl: f }, t.id, input());
    await simpanKonten({ repos: r, drive, fetchImpl: f }, t.id, input());
    const hasil = await simpanKonten({ repos: r, drive, fetchImpl: f }, t.id, input());
    expect(hasil!.versi).toBe(3);
  });
  it("berkas base64 disimpan tanpa fetch", async () => {
    const t = await tugas();
    const f = vi.fn();
    const hasil = await simpanKonten({ repos: r, drive, fetchImpl: f as never }, t.id, {
      ...input(),
      gambar: [{ berkas: png(1080, 1080).toString("base64"), ukuran: "1080x1080", tautanDesain: "" }],
    });
    expect(f).not.toHaveBeenCalled();
    expect(hasil!.konten.map((k) => k.namaFile)).toEqual(["v1-1080x1080-1.png"]);
  });
});
