import { describe, expect, it } from "vitest";
import { GoogleNotConnectedError } from "../../../src/lib/google/client";
import { BerkasTidakDitemukan, IzinDriveKurang, kueriVideo, petakanGalatDrive } from "../../../src/lib/drive/gateway";
import { createFakeDriveGateway } from "../../../src/lib/drive/fakeGateway";

const galat = (code: number, reason: string) => ({
  code,
  errors: [{ reason }],
  response: { status: code, data: { error: { errors: [{ reason }] } } },
});

describe("petakanGalatDrive", () => {
  it("403 izin kurang menjadi IzinDriveKurang", () => {
    for (const r of ["insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT"]) {
      const e = petakanGalatDrive(galat(403, r));
      expect(e).toBeInstanceOf(IzinDriveKurang);
      expect(e).toBeInstanceOf(GoogleNotConnectedError);
      expect((e as Error).message).toBe(
        "Difund belum punya izin Google Drive. Keluar, lalu masuk lagi dengan Google untuk memberi izin.",
      );
    }
  });
  it("404 menjadi galat tidak ditemukan", () => {
    const e = petakanGalatDrive(galat(404, "notFound")) as Error;
    expect(e.message).toBe("Berkas Google Drive tidak ditemukan atau tidak bisa diakses");
    expect(e).not.toBeInstanceOf(GoogleNotConnectedError);
  });
  it("404 menjadi BerkasTidakDitemukan", () => {
    expect(petakanGalatDrive(galat(404, "notFound"))).toBeInstanceOf(BerkasTidakDitemukan);
  });
  it("code berupa string non-angka tetap dikenali", () => {
    const e = petakanGalatDrive({ code: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" });
    expect(e).toBeInstanceOf(IzinDriveKurang);
  });
  it("galat lain diteruskan", () => {
    const x = new Error("x");
    expect(petakanGalatDrive(x)).toBe(x);
  });
});

describe("fake gateway: metaBerkas dan aliranBerkas", () => {
  const isi = async (s: ReadableStream<Uint8Array>) => Buffer.from(await new Response(s).arrayBuffer()).toString();
  it("membaca meta dan memotong isi sesuai rentang (akhir inklusif)", async () => {
    const gw = createFakeDriveGateway();
    const { id } = await gw.unggah({ nama: "v1.mp4", mimeType: "video/mp4", data: Buffer.from("0123456789"), indukId: "f" });
    expect(await gw.metaBerkas(id)).toEqual({ nama: "v1.mp4", mimeType: "video/mp4", ukuran: 10 });
    expect(await isi(await gw.aliranBerkas(id))).toBe("0123456789");
    expect(await isi(await gw.aliranBerkas(id, { awal: 2, akhir: 4 }))).toBe("234");
  });
  it("berkas tak ada menjadi BerkasTidakDitemukan", async () => {
    const gw = createFakeDriveGateway();
    await expect(gw.metaBerkas("nope")).rejects.toBeInstanceOf(BerkasTidakDitemukan);
    await expect(gw.aliranBerkas("nope")).rejects.toBeInstanceOf(BerkasTidakDitemukan);
  });
});

describe("kueriVideo", () => {
  it("meng-escape kutip pada id folder", () => {
    expect(kueriVideo("a'b")).toContain("'a\\'b' in parents");
  });
});

describe("fake gateway: daftarVideo", () => {
  it("hanya MP4 dan MOV di folder itu, durasi dari opsi atau null", async () => {
    const gw = createFakeDriveGateway({ durasiVideo: { "a.mp4": 7.5 } });
    const d = Buffer.from("x");
    await gw.unggah({ nama: "a.mp4", mimeType: "video/mp4", data: d, indukId: "f" });
    await gw.unggah({ nama: "b.mov", mimeType: "video/quicktime", data: d, indukId: "f" });
    await gw.unggah({ nama: "c.jpg", mimeType: "image/jpeg", data: d, indukId: "f" });
    await gw.unggah({ nama: "d.mp4", mimeType: "video/mp4", data: d, indukId: "lain" });
    const hasil = await gw.daftarVideo("f", 30);
    expect(hasil.map((v) => [v.nama, v.durasi]).sort()).toEqual([["a.mp4", 7.5], ["b.mov", null]]);
  });
});
