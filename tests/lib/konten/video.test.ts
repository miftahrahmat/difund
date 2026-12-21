import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AksiRepo } from "../../../src/lib/aksi/repo";
import { createFakeDriveGateway } from "../../../src/lib/drive/fakeGateway";
import { IzinDriveKurang } from "../../../src/lib/drive/gateway";
import { resetFolderCacheForTests } from "../../../src/lib/drive/folder";
import { bacaMp4 } from "../../../src/lib/konten/media";
import { TREK_MUSIK } from "../../../src/lib/konten/musik";
import { KontenRepo } from "../../../src/lib/konten/repo";
import { simpanKonten } from "../../../src/lib/konten/simpan";
import { KontenDitolak } from "../../../src/lib/konten/unduh";
import { parseDataVideo, simpanVideo, type DataVideo } from "../../../src/lib/konten/video";
import { LaporanRepo } from "../../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { AlurTidakBoleh, type Repos } from "../../../src/lib/tugas/alur";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../../src/lib/tugas/repo";
import type { JenisTugas, Tugas, TugasStatus } from "../../../src/lib/tugas/types";
import { jpeg, png } from "./gambarUji";

const FIX = join(__dirname, "../../fixtures/video");
const fixture = (n: string) => readFileSync(join(FIX, n));
const VIDEO_12 = fixture("uji-1080x1920-12s.mp4");
const NARASI = fixture("uji-narasi.wav");
const MB = 1024 * 1024;

const CFG = "cfg";
let gw: FakeSheetsGateway;
let r: Repos;
let drive: ReturnType<typeof createFakeDriveGateway>;
let storyboard: Tugas;

const dataVideo = (ubah: Partial<DataVideo> = {}): DataVideo => ({
  teks: { utama: "Utama", judul: "Judul", deskripsi: "", cta: "Donasi" },
  fotoDipakai: ["a.jpg"],
  musik: "mixkit-614",
  suara: "Aoede",
  durasi: 12,
  storyboardId: storyboard.id,
  ...ubah,
});
const input = (ubah: Partial<Parameters<typeof simpanVideo>[2]> = {}) => ({
  video: VIDEO_12,
  sampul: jpeg(1080, 1920),
  narasi: NARASI,
  kataAsli: Buffer.from(JSON.stringify([{ kata: "Halo", mulai: 0, akhir: 0.4 }])),
  data: dataVideo(),
  ...ubah,
});

async function buat(jenis: JenisTugas, status: TugasStatus, peran: Tugas["peran"] = "video editor") {
  const [t] = await r.tugas.createMany([
    { keputusanId: "k", indukId: "", programId: "sudan", jenis, peran, judul: "J", isi: "", status },
  ]);
  return t;
}
const tugasVideo = (status: TugasStatus = "dikerjakan") => buat("konten video", status);

beforeEach(async () => {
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
  storyboard = await buat("storyboard video", "disetujui");
});

describe("TREK_MUSIK", () => {
  it("berisi trek awal", () => {
    expect(TREK_MUSIK).toEqual([
      {
        id: "mixkit-614",
        judul: "Silent Descent",
        suasana: "haru, harapan",
        sumber: "https://mixkit.co/free-stock-music/",
        lisensi: "Mixkit Stock Music Free License",
        diperiksa: "2026-12-14",
        sedihMulai: 0,
        harapanMulai: 71.2,
        berkas: "mixkit-614.mp3",
      },
    ]);
  });
});

describe("parseDataVideo", () => {
  const sah = () => ({
    teks: { utama: " Utama ", judul: "Judul", cta: "Donasi" },
    fotoDipakai: ["a.jpg"],
    musik: "mixkit-614",
    suara: "Aoede",
    durasi: 12.4,
    storyboardId: "tgs_1",
  });
  const galat = (raw: unknown) => {
    const h = parseDataVideo(raw);
    return h.ok ? "" : h.error;
  };
  it("fotoDipakai video sampai 20 item", () => {
    expect(parseDataVideo({ ...sah(), fotoDipakai: Array(20).fill("a.mp4") }).ok).toBe(true);
    expect(galat({ ...sah(), fotoDipakai: Array(21).fill("a.mp4") })).toBe("Foto dan klip dipakai maksimal 20 item");
  });
  it("data sah dirapikan", () => {
    const h = parseDataVideo(sah());
    expect(h).toEqual({
      ok: true,
      data: {
        teks: { utama: "Utama", judul: "Judul", deskripsi: "", cta: "Donasi" },
        fotoDipakai: ["a.jpg"],
        musik: "mixkit-614",
        suara: "Aoede",
        durasi: 12.4,
        storyboardId: "tgs_1",
      },
    });
  });
  it("fotoDipakai boleh kosong", () => {
    const tanpa: Partial<ReturnType<typeof sah>> = sah();
    delete tanpa.fotoDipakai;
    const h = parseDataVideo(tanpa);
    expect(h.ok && h.data.fotoDipakai).toEqual([]);
  });
  it("batas teks sama dengan konten gambar", () => {
    expect(galat({ ...sah(), teks: { ...sah().teks, judul: "x".repeat(256) } })).toBe("Judul maksimal 255 karakter");
    expect(galat({ ...sah(), teks: { ...sah().teks, cta: "" } })).toBe("CTA wajib diisi");
    expect(galat({ ...sah(), teks: { ...sah().teks, utama: "x".repeat(2001) } })).toBe("Teks utama maksimal 2000 karakter");
  });
  it("data pribadi ditolak", () => {
    expect(galat({ ...sah(), teks: { ...sah().teks, utama: "hubungi 081234567890" } })).toBe(
      "Isi tidak boleh memuat email atau nomor telepon",
    );
  });
  it("musik harus id trek yang dikenal", () => {
    expect(galat({ ...sah(), musik: "lain" })).toBe("Musik harus salah satu id di daftar trek musik");
  });
  it("suara 1–100 karakter", () => {
    expect(galat({ ...sah(), suara: " " })).toBe("Suara wajib diisi");
    expect(galat({ ...sah(), suara: "x".repeat(101) })).toBe("Suara maksimal 100 karakter");
  });
  it("durasi 10–75 detik", () => {
    expect(galat({ ...sah(), durasi: 9.9 })).toBe("Durasi harus 10–75 detik");
    expect(galat({ ...sah(), durasi: 75.1 })).toBe("Durasi harus 10–75 detik");
    expect(galat({ ...sah(), durasi: "12" })).toBe("Durasi harus berupa angka detik");
    expect(parseDataVideo({ ...sah(), durasi: 75 }).ok).toBe(true);
  });
  it("storyboardId wajib", () => {
    const tanpa: Partial<ReturnType<typeof sah>> = sah();
    delete tanpa.storyboardId;
    expect(galat(tanpa)).toBe("storyboardId wajib diisi");
  });
});

describe("simpanVideo", () => {
  it("tugas tak ada -> null", async () => {
    expect(await simpanVideo({ repos: r, drive }, "nope", input())).toBeNull();
  });

  it("empat berkas di folder Konten/<program>/<tugas> dan satu baris video versi 1; unggah kedua versi 2", async () => {
    const t = await tugasVideo();
    const unggah = vi.spyOn(drive, "unggah");
    const hasil = await simpanVideo({ repos: r, drive }, t.id, input());
    expect(hasil!.versi).toBe(1);

    const folder = await drive.cariAtauBuatFolder(
      t.id,
      await drive.cariAtauBuatFolder("sudan", await drive.cariAtauBuatFolder("Konten", await drive.cariAtauBuatFolder("Difund", "root"))),
    );
    expect(unggah.mock.calls.map(([b]) => [b.nama, b.mimeType, b.indukId])).toEqual([
      ["v1-1080x1920.mp4", "video/mp4", folder],
      ["v1-1080x1920-sampul.jpg", "image/jpeg", folder],
      ["v1-narasi.wav", "audio/wav", folder],
      ["v1-kata.json", "application/json", folder],
    ]);
    const [idVideo, idSampul, idNarasi, idKata] = await Promise.all(unggah.mock.results.map((x) => x.value));
    expect((await drive.metaBerkas(idVideo.id)).ukuran).toBe(VIDEO_12.length);

    const k = hasil!.konten;
    expect(k).toMatchObject({
      tugasId: t.id,
      versi: 1,
      media: "video",
      ukuran: "1080x1920",
      driveFileId: idVideo.id,
      namaFile: "v1-1080x1920.mp4",
      tautanDesain: "",
      sampulFileId: idSampul.id,
      narasiFileId: idNarasi.id,
      kataFileId: idKata.id,
      storyboardId: storyboard.id,
      musik: "mixkit-614",
      suara: "Aoede",
      teksUtama: "Utama",
      judul: "Judul",
      deskripsi: "",
      cta: "Donasi",
      fotoDipakai: ["a.jpg"],
    });
    expect(k.durasi).toBeCloseTo(12, 1);
    expect(await r.konten.list({ tugasId: t.id })).toEqual([k]);

    const kedua = await simpanVideo({ repos: r, drive }, t.id, input());
    expect(kedua!.versi).toBe(2);
    expect(kedua!.konten.namaFile).toBe("v2-1080x1920.mp4");
    expect(unggah.mock.calls.slice(4).map(([b]) => b.nama)).toEqual([
      "v2-1080x1920.mp4",
      "v2-1080x1920-sampul.jpg",
      "v2-narasi.wav",
      "v2-kata.json",
    ]);
    expect(await r.konten.list({ tugasId: t.id })).toHaveLength(2);
  });

  it("versi mengikuti versi tertinggi semua baris tugas, termasuk baris gambar", async () => {
    const t = await tugasVideo();
    await r.konten.appendMany([{ ...(await simpanVideo({ repos: r, drive }, t.id, input()))!.konten, id: "knt_x", versi: 4 }]);
    expect((await simpanVideo({ repos: r, drive }, t.id, input()))!.versi).toBe(5);
  });

  it("moov di akhir berkas tetap diterima", async () => {
    const t = await tugasVideo();
    const h = await simpanVideo({ repos: r, drive }, t.id, input({ video: fixture("uji-1080x1920-12s-moovakhir.mp4") }));
    expect(h!.versi).toBe(1);
  });

  it("selisih durasi di bawah 0,5 detik diterima", async () => {
    const t = await tugasVideo();
    const durasi = bacaMp4(VIDEO_12)!.durasi + 0.49;
    expect((await simpanVideo({ repos: r, drive }, t.id, input({ data: dataVideo({ durasi }) })))!.versi).toBe(1);
  });

  describe("ditolak 400 tanpa berkas di Drive", () => {
    const kasus: [string, () => Partial<Parameters<typeof simpanVideo>[2]>, string][] = [
      ["video 1080x1350", () => ({ video: fixture("uji-1080x1350-12s.mp4") }), "Ukuran video 1080×1350 tidak sesuai 1080x1920"],
      ["video 5 detik", () => ({ video: fixture("uji-1080x1920-5s.mp4"), data: dataVideo({ durasi: 10 }) }), "Durasi video harus 10–75 detik"],
      ["durasi data 13 untuk video 12 detik", () => ({ data: dataVideo({ durasi: 13 }) }), "Durasi di data (13 detik) tidak cocok dengan video"],
      ["video bukan MP4", () => ({ video: jpeg(1080, 1920) }), "Video harus berupa MP4"],
      ["video lebih dari 50 MB", () => ({ video: Buffer.concat([VIDEO_12, Buffer.alloc(50 * MB + 1 - VIDEO_12.length)]) }), "Video lebih dari 50 MB"],
      ["sampul PNG", () => ({ sampul: png(1080, 1920) }), "Sampul harus berupa JPEG"],
      ["sampul JPEG 1080x1350", () => ({ sampul: jpeg(1080, 1350) }), "Ukuran sampul 1080×1350 tidak sesuai 1080x1920"],
      ["sampul lebih dari 2 MB", () => ({ sampul: jpeg(1080, 1920, 2 * MB) }), "Sampul lebih dari 2 MB"],
      ["narasi bukan WAV", () => ({ narasi: VIDEO_12 }), "Narasi harus berupa WAV"],
      ["narasi lebih dari 10 MB", () => ({ narasi: Buffer.concat([NARASI, Buffer.alloc(10 * MB)]) }), "Narasi lebih dari 10 MB"],
      ["kataAsli bukan JSON", () => ({ kataAsli: Buffer.from("bukan json") }), "Waktu kata harus berupa JSON"],
      ["kataAsli lebih dari 200 KB", () => ({ kataAsli: Buffer.from(JSON.stringify("x".repeat(200 * 1024))) }), "Waktu kata lebih dari 200 KB"],
    ];
    it.each(kasus)("%s", async (_n, ubah, pesan) => {
      const t = await tugasVideo();
      const unggah = vi.spyOn(drive, "unggah");
      const folder = vi.spyOn(drive, "cariAtauBuatFolder");
      const append = vi.spyOn(r.konten, "appendMany");
      const p = simpanVideo({ repos: r, drive }, t.id, input(ubah()));
      await expect(p).rejects.toBeInstanceOf(KontenDitolak);
      await expect(p).rejects.toThrow(pesan);
      expect(unggah).not.toHaveBeenCalled();
      expect(folder).not.toHaveBeenCalled();
      expect(append).not.toHaveBeenCalled();
    });
  });

  describe("ditolak 409 tanpa berkas di Drive", () => {
    const tolak = async (t: Tugas, data: DataVideo, pesan: string) => {
      const unggah = vi.spyOn(drive, "unggah");
      const p = simpanVideo({ repos: r, drive }, t.id, input({ data }));
      await expect(p).rejects.toBeInstanceOf(AlurTidakBoleh);
      await expect(p).rejects.toThrow(pesan);
      expect(unggah).not.toHaveBeenCalled();
    };
    it("tugas konten gambar", async () => {
      await tolak(await buat("konten gambar", "dikerjakan", "desainer"), dataVideo(), "Hanya tugas konten video yang bisa menerima video");
    });
    it("tugas menunggu persetujuan", async () => {
      await tolak(await tugasVideo("menunggu persetujuan"), dataVideo(), "Tugas sedang menunggu atau sudah selesai, tidak bisa diubah agen");
    });
    it("storyboardId milik storyboard revisi", async () => {
      const sbRevisi = await buat("storyboard video", "revisi");
      await tolak(await tugasVideo(), dataVideo({ storyboardId: sbRevisi.id }), "Storyboard tidak ditemukan atau belum disetujui");
    });
    it("copy saudara belum disetujui", async () => {
      await buat("copy", "menunggu persetujuan", "copywriter");
      await tolak(await tugasVideo(), dataVideo(), "Copy belum disetujui pemilik");
    });
  });

  it("unggah gagal di tengah: galat terbungkus dan tanpa appendMany", async () => {
    const t = await tugasVideo();
    const asli = drive.unggah.bind(drive);
    let n = 0;
    vi.spyOn(drive, "unggah").mockImplementation(async (b) => {
      if (++n === 3) throw new Error("kuota habis");
      return asli(b);
    });
    const append = vi.spyOn(r.konten, "appendMany");
    await expect(simpanVideo({ repos: r, drive }, t.id, input())).rejects.toThrow(
      "Gagal menyimpan video versi 1: kuota habis. Berkas yang sudah terunggah mungkin tertinggal di Drive; kirim ulang untuk membuat versi baru.",
    );
    expect(append).not.toHaveBeenCalled();
  });

  it("galat izin Google diteruskan apa adanya", async () => {
    const t = await tugasVideo();
    const e = new IzinDriveKurang();
    vi.spyOn(drive, "unggah").mockRejectedValue(e);
    await expect(simpanVideo({ repos: r, drive }, t.id, input())).rejects.toBe(e);
  });
});

describe("simpanKonten untuk tugas konten video", () => {
  it("ditolak AlurTidakBoleh tanpa unggah", async () => {
    const t = await tugasVideo();
    const unggah = vi.spyOn(drive, "unggah");
    const f = vi.fn();
    await expect(
      simpanKonten({ repos: r, drive, fetchImpl: f as never }, t.id, {
        gambar: [{ berkas: png(1080, 1080).toString("base64"), ukuran: "1080x1080", tautanDesain: "" }],
        teks: { utama: "U", judul: "J", deskripsi: "", cta: "C" },
        fotoDipakai: [],
      }),
    ).rejects.toThrow(new AlurTidakBoleh("Hanya tugas konten gambar yang bisa menerima gambar"));
    expect(unggah).not.toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
  });
});
