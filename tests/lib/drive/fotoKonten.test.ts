import { describe, expect, it } from "vitest";
import { createFakeDriveGateway } from "../../../src/lib/drive/fakeGateway";
import { bagiJatah, daftarFotoKonten, MAKS_SUBFOLDER } from "../../../src/lib/drive/fotoKonten";

const jpg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);

async function siapkan() {
  const drive = createFakeDriveGateway();
  const akar = await drive.cariAtauBuatFolder("Link konten", "root");
  return { drive, akar };
}

describe("bagiJatah", () => {
  it("membagi rata, sisa ke kelompok yang masih punya foto", () => {
    expect(bagiJatah([10, 10, 10], 6)).toEqual([2, 2, 2]);
    expect(bagiJatah([1, 10, 10], 7)).toEqual([1, 3, 3]);
    expect(bagiJatah([2, 0, 3], 60)).toEqual([2, 0, 3]);
    expect(bagiJatah([5, 5], 3)).toEqual([2, 1]);
    expect(bagiJatah([], 10)).toEqual([]);
    expect(bagiJatah([4], 0)).toEqual([0]);
  });
});

describe("daftarFotoKonten", () => {
  it("foto langsung di folder utama: folder kosong", async () => {
    const { drive, akar } = await siapkan();
    await drive.unggah({ nama: "a.jpg", mimeType: "image/jpeg", data: jpg, indukId: akar });
    const foto = await daftarFotoKonten(drive, akar, 60);
    expect(foto.map((f) => [f.folder, f.nama])).toEqual([["", "a.jpg"]]);
  });

  it("membaca subfolder satu tingkat dan memberi nama folder asal", async () => {
    const { drive, akar } = await siapkan();
    const pangan = await drive.cariAtauBuatFolder("01. [Pangan]", akar);
    const masjid = await drive.cariAtauBuatFolder("04. [Pembangunan Masjid]", akar);
    const dalam = await drive.cariAtauBuatFolder("Arsip", pangan);
    await drive.unggah({ nama: "p1.jpg", mimeType: "image/jpeg", data: jpg, indukId: pangan });
    await drive.unggah({ nama: "m1.jpg", mimeType: "image/jpeg", data: jpg, indukId: masjid });
    await drive.unggah({ nama: "terlalu-dalam.jpg", mimeType: "image/jpeg", data: jpg, indukId: dalam });
    await drive.unggah({ nama: "catatan.pdf", mimeType: "application/pdf", data: jpg, indukId: pangan });

    const foto = await daftarFotoKonten(drive, akar, 60);
    expect(foto.map((f) => [f.folder, f.nama])).toEqual([
      ["01. [Pangan]", "p1.jpg"],
      ["04. [Pembangunan Masjid]", "m1.jpg"],
    ]);
  });

  it("folder utama dulu, lalu subfolder urut nama; tiap kelompok terbaru dulu", async () => {
    const { drive, akar } = await siapkan();
    const b = await drive.cariAtauBuatFolder("B", akar);
    const a = await drive.cariAtauBuatFolder("A", akar);
    await drive.unggah({ nama: "b-lama.jpg", mimeType: "image/jpeg", data: jpg, indukId: b });
    await drive.unggah({ nama: "b-baru.jpg", mimeType: "image/jpeg", data: jpg, indukId: b });
    await drive.unggah({ nama: "a1.jpg", mimeType: "image/jpeg", data: jpg, indukId: a });
    await drive.unggah({ nama: "utama.jpg", mimeType: "image/jpeg", data: jpg, indukId: akar });

    const foto = await daftarFotoKonten(drive, akar, 60);
    expect(foto.map((f) => f.nama)).toEqual(["utama.jpg", "a1.jpg", "b-baru.jpg", "b-lama.jpg"]);
  });

  it("jatah dibagi rata: satu folder besar tidak menghabiskan batas", async () => {
    const { drive, akar } = await siapkan();
    const besar = await drive.cariAtauBuatFolder("01. Besar", akar);
    const kecil = await drive.cariAtauBuatFolder("02. Kecil", akar);
    for (let i = 0; i < 10; i++) {
      await drive.unggah({ nama: `besar${i}.jpg`, mimeType: "image/jpeg", data: jpg, indukId: besar });
    }
    await drive.unggah({ nama: "kecil0.jpg", mimeType: "image/jpeg", data: jpg, indukId: kecil });
    await drive.unggah({ nama: "kecil1.jpg", mimeType: "image/jpeg", data: jpg, indukId: kecil });

    const foto = await daftarFotoKonten(drive, akar, 4);
    expect(foto).toHaveLength(4);
    expect(foto.filter((f) => f.folder === "02. Kecil")).toHaveLength(2);
    expect(foto.filter((f) => f.folder === "01. Besar").map((f) => f.nama)).toEqual(["besar9.jpg", "besar8.jpg"]);
  });

  it(`subfolder dibatasi ${MAKS_SUBFOLDER}`, async () => {
    const { drive, akar } = await siapkan();
    for (let i = 0; i < MAKS_SUBFOLDER + 5; i++) {
      const f = await drive.cariAtauBuatFolder(`F${String(i).padStart(2, "0")}`, akar);
      await drive.unggah({ nama: `f${i}.jpg`, mimeType: "image/jpeg", data: jpg, indukId: f });
    }
    const foto = await daftarFotoKonten(drive, akar, 100);
    expect(new Set(foto.map((f) => f.folder)).size).toBe(MAKS_SUBFOLDER);
  });

  it("tanpa foto di mana pun: daftar kosong", async () => {
    const { drive, akar } = await siapkan();
    await drive.cariAtauBuatFolder("Kosong", akar);
    expect(await daftarFotoKonten(drive, akar, 60)).toEqual([]);
  });
});
