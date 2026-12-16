import { beforeEach, describe, expect, it } from "vitest";
import { AksiRepo } from "../../../src/lib/aksi/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { KontenRepo } from "../../../src/lib/konten/repo";
import { LaporanRepo } from "../../../src/lib/laporan/repo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../../src/lib/tugas/repo";
import {
  AlurTidakBoleh,
  buatKeputusanPemilik,
  buatPesananKonten,
  buatSubTugas,
  konfirmasiKeputusan,
  pastikanCopyDisetujui,
  pastikanStoryboardDisetujui,
  tolakKeputusan,
  ubahStatusTugasPemilik,
  ubahTugasAgen,
  usulkanKeputusan,
  type Repos,
} from "../../../src/lib/tugas/alur";
import type { RencanaTugas } from "../../../src/lib/tugas/types";

const CFG = "cfg";
const rencana: RencanaTugas[] = [
  { jenis: "konten gambar", peran: "desainer", judul: "Tiga gambar usia 35–54" },
  { jenis: "copy", peran: "copywriter", judul: "Copy iklan" },
];
const input = {
  programId: "sudan",
  laporanId: "",
  rapatId: "rpt1",
  rapatJudul: "Rapat Senin",
  teks: "Tambah konten usia 35–54",
  kutipan: "kutipan",
  rencana,
};

let gw: FakeSheetsGateway;
let r: Repos;
let tick: number;
const now = () => new Date(Date.UTC(2026, 11, 8, 0, 0, tick++));

beforeEach(() => {
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  tick = 0;
  r = {
    keputusan: new KeputusanRepo(gw, CFG, now),
    tugas: new TugasRepo(gw, CFG, now),
    riwayat: new RiwayatRepo(gw, CFG),
    laporan: new LaporanRepo(gw, CFG, now),
    konten: new KontenRepo(gw, CFG),
    aksi: new AksiRepo(gw, CFG, now),
  };
});

const PESAN_COPY = "Copy belum disetujui pemilik: kerjakan setelah tugas copy disetujui";
const PESAN_STORYBOARD = "Storyboard belum disetujui pemilik: kerjakan konten video setelah storyboard disetujui";
const jmlTugas = async () => (await r.tugas.list()).length;

async function induk(status: "antre" | "dikerjakan" | "disetujui" | "dibatalkan" = "antre") {
  const [t] = await r.tugas.createMany([
    { keputusanId: "kep_x", indukId: "", programId: "sudan", jenis: "umum", peran: "strategi", judul: "Induk", isi: "", status },
  ]);
  return t;
}
const sub = (indukId: string) => ({ indukId, jenis: "copy" as const, peran: "copywriter" as const, judul: "Sub", isi: "" });

describe("konfirmasi / tolak", () => {
  it("konfirmasi membuat satu tugas antre per rencana, status dikonfirmasi, riwayat ditulis, laporan → sudah dibahas", async () => {
    const lap = await r.laporan.create({
      programId: "sudan", dari: "2026-12-01", sampai: "2026-12-07", judul: "L", status: "siap dibahas",
      isi: { ringkasan: "x", temuan: [], usulan: [] },
    });
    const k = await usulkanKeputusan(r, { ...input, laporanId: lap.id });
    const hasil = await konfirmasiKeputusan(r, k.id);
    expect(hasil!.keputusan.status).toBe("dikonfirmasi");
    expect(hasil!.tugas).toHaveLength(2);
    expect(hasil!.tugas.every((t) => t.status === "antre" && t.keputusanId === k.id && t.indukId === "")).toBe(true);
    expect((await r.keputusan.get(k.id))!.status).toBe("dikonfirmasi");
    const rw = await r.riwayat.list();
    expect(rw.filter((x) => x.objekId === k.id).map((x) => [x.dari, x.ke, x.pelaku])).toEqual([
      ["", "usulan", "strategi"],
      ["usulan", "dikonfirmasi", "pemilik"],
    ]);
    expect(rw.filter((x) => x.objek === "tugas").every((x) => x.dari === "" && x.ke === "antre" && x.pelaku === "pemilik")).toBe(true);
    expect((await r.laporan.get(lap.id))!.status).toBe("sudah dibahas");
  });

  it("konfirmasi dua kali → panggilan kedua AlurTidakBoleh, jumlah tugas tetap", async () => {
    const k = await usulkanKeputusan(r, input);
    await konfirmasiKeputusan(r, k.id);
    await expect(konfirmasiKeputusan(r, k.id)).rejects.toThrow(new AlurTidakBoleh("Keputusan sudah diproses"));
    expect(await jmlTugas()).toBe(2);
  });

  it("konfirmasi diulang setelah update status gagal → tidak membuat tugas baru", async () => {
    const k = await usulkanKeputusan(r, input);
    const asli = gw.writeRanges.bind(gw);
    let gagal = true;
    gw.writeRanges = async (...a: Parameters<typeof asli>) => {
      if (gagal && a[1].some((d) => d.range.includes("Keputusan"))) {
        gagal = false;
        throw new Error("gagal tulis");
      }
      return asli(...a);
    };
    await expect(konfirmasiKeputusan(r, k.id)).rejects.toThrow("gagal tulis");
    expect(await jmlTugas()).toBe(2);
    expect((await r.keputusan.get(k.id))!.status).toBe("usulan");
    const hasil = await konfirmasiKeputusan(r, k.id);
    expect(hasil!.keputusan.status).toBe("dikonfirmasi");
    expect(hasil!.tugas).toHaveLength(2);
    expect(await jmlTugas()).toBe(2);
  });

  it("konfirmasi dengan edit rencana memakai rencana hasil edit", async () => {
    const k = await usulkanKeputusan(r, input);
    const edit = [{ jenis: "brief" as const, peran: "strategi" as const, judul: "Brief baru" }];
    const hasil = await konfirmasiKeputusan(r, k.id, { teks: "Teks baru", rencana: edit });
    expect(hasil!.tugas.map((t) => t.judul)).toEqual(["Brief baru"]);
    expect(hasil!.keputusan.teks).toBe("Teks baru");
    expect((await r.keputusan.get(k.id))!.rencana).toEqual(edit);
  });

  it("konfirmasi dengan laporanId yang tidak ada → tetap berhasil; id tak ada → null", async () => {
    const k = await usulkanKeputusan(r, { ...input, laporanId: "lap_hilang" });
    expect((await konfirmasiKeputusan(r, k.id))!.keputusan.status).toBe("dikonfirmasi");
    expect(await konfirmasiKeputusan(r, "kep_tidakada")).toBeNull();
  });

  it("tolak → ditolak, tidak ada tugas; tolak lagi → AlurTidakBoleh", async () => {
    const k = await usulkanKeputusan(r, input);
    expect((await tolakKeputusan(r, k.id))!.status).toBe("ditolak");
    expect(await jmlTugas()).toBe(0);
    const rw = (await r.riwayat.list()).filter((x) => x.objekId === k.id);
    expect(rw[1]).toMatchObject({ dari: "usulan", ke: "ditolak", pelaku: "pemilik" });
    await expect(tolakKeputusan(r, k.id)).rejects.toThrow("Keputusan sudah diproses");
    expect(await tolakKeputusan(r, "kep_tidakada")).toBeNull();
  });

  it("usulkan duplikat rapatId+teks → AlurTidakBoleh; teks beda → boleh", async () => {
    await usulkanKeputusan(r, input);
    await expect(usulkanKeputusan(r, input)).rejects.toThrow(new AlurTidakBoleh("Keputusan ini sudah ada"));
    await usulkanKeputusan(r, { ...input, teks: "Lain" });
    expect(await r.keputusan.list()).toHaveLength(2);
  });

  it("buatKeputusanPemilik → dikonfirmasi langsung, tugas dan riwayat (usulan lalu dikonfirmasi)", async () => {
    const { keputusan, tugas } = await buatKeputusanPemilik(r, { ...input, rapatId: "" });
    expect(keputusan).toMatchObject({ status: "dikonfirmasi", oleh: "pemilik" });
    expect(tugas).toHaveLength(2);
    const rw = await r.riwayat.list();
    expect(rw).toHaveLength(4);
    expect(rw.filter((x) => x.objekId === keputusan.id).map((x) => [x.dari, x.ke, x.pelaku])).toEqual([
      ["", "usulan", "pemilik"],
      ["usulan", "dikonfirmasi", "pemilik"],
    ]);
  });

  it("buatKeputusanPemilik dengan laporanId → laporan sudah dibahas", async () => {
    const lap = await r.laporan.create({
      programId: "sudan", dari: "2026-12-01", sampai: "2026-12-07", judul: "L", status: "siap dibahas",
      isi: { ringkasan: "x", temuan: [], usulan: [] },
    });
    await buatKeputusanPemilik(r, { ...input, rapatId: "", laporanId: lap.id });
    expect((await r.laporan.get(lap.id))!.status).toBe("sudah dibahas");
  });

  it("usulkan: teks sama dengan huruf besar atau spasi berbeda → duplikat", async () => {
    await usulkanKeputusan(r, input);
    await expect(
      usulkanKeputusan(r, { ...input, teks: "  tambah   KONTEN usia 35–54 " }),
    ).rejects.toThrow(new AlurTidakBoleh("Keputusan ini sudah ada"));
    expect(await r.keputusan.list()).toHaveLength(1);
  });

  it("tolak keputusan yang sudah punya tugas → ditolak, status tetap usulan", async () => {
    const k = await usulkanKeputusan(r, input);
    const asli = gw.writeRanges.bind(gw);
    gw.writeRanges = async (...a: Parameters<typeof asli>) => {
      if (a[1].some((d) => d.range.includes("Keputusan"))) throw new Error("gagal tulis");
      return asli(...a);
    };
    await expect(konfirmasiKeputusan(r, k.id)).rejects.toThrow("gagal tulis");
    gw.writeRanges = asli;
    await expect(tolakKeputusan(r, k.id)).rejects.toThrow(
      new AlurTidakBoleh("Keputusan sudah punya tugas, konfirmasi ulang"),
    );
    expect((await r.keputusan.get(k.id))!.status).toBe("usulan");
  });

  it("konfirmasi ulang dengan edit rencana berbeda memakai tugas yang sudah ada untuk rencana", async () => {
    const k = await usulkanKeputusan(r, input);
    const asli = gw.writeRanges.bind(gw);
    gw.writeRanges = async (...a: Parameters<typeof asli>) => {
      if (a[1].some((d) => d.range.includes("Keputusan"))) throw new Error("gagal tulis");
      return asli(...a);
    };
    await expect(konfirmasiKeputusan(r, k.id)).rejects.toThrow("gagal tulis");
    gw.writeRanges = asli;
    const edit = [{ jenis: "brief" as const, peran: "strategi" as const, judul: "Brief lain" }];
    const hasil = await konfirmasiKeputusan(r, k.id, { rencana: edit });
    expect(await jmlTugas()).toBe(2);
    expect(hasil!.keputusan.rencana).toEqual(rencana);
    expect((await r.keputusan.get(k.id))!.rencana).toEqual(rencana);
  });
});

describe("sub-tugas", () => {
  it("di bawah sub-tugas / induk disetujui / dibatalkan / ke-17 → ditolak, tidak ada baris baru", async () => {
    const p = await induk();
    const s = (await buatSubTugas(r, sub(p.id)))!;
    await expect(buatSubTugas(r, sub(s.id))).rejects.toThrow("Sub-tugas tidak boleh punya sub-tugas");
    const a = await induk("disetujui");
    const b = await induk("dibatalkan");
    await expect(buatSubTugas(r, sub(a.id))).rejects.toThrow("Induk tidak bisa diberi sub-tugas");
    await expect(buatSubTugas(r, sub(b.id))).rejects.toThrow(AlurTidakBoleh);
    for (let i = 0; i < 15; i++) await buatSubTugas(r, sub(p.id));
    const sebelum = await jmlTugas();
    await expect(buatSubTugas(r, sub(p.id))).rejects.toThrow("Sub-tugas maksimal 16");
    expect(await jmlTugas()).toBe(sebelum);
    expect(await buatSubTugas(r, sub("tgs_hilang"))).toBeNull();
  });

  it("mewarisi keputusanId dan programId induk, antre, riwayat pelaku = peran induk", async () => {
    const p = await induk("dikerjakan");
    const s = (await buatSubTugas(r, sub(p.id)))!;
    expect(s).toMatchObject({ keputusanId: "kep_x", programId: "sudan", status: "antre", indukId: p.id });
    expect((await r.riwayat.list())[0]).toMatchObject({ objek: "tugas", objekId: s.id, dari: "", ke: "antre", pelaku: "strategi" });
  });
});

describe("batalkan induk", () => {
  it("membatalkan sub-tugas yang belum final, riwayat pelaku pemilik dengan catatan", async () => {
    const p = await induk("dikerjakan");
    const a = (await buatSubTugas(r, sub(p.id)))!;
    const b = (await buatSubTugas(r, sub(p.id)))!;
    const c = (await buatSubTugas(r, sub(p.id)))!;
    await r.tugas.update(b.id, { status: "disetujui" });
    await ubahTugasAgen(r, c.id, { status: "dikerjakan" });
    await ubahStatusTugasPemilik(r, p.id, "dibatalkan");
    expect((await r.tugas.get(a.id))!.status).toBe("dibatalkan");
    expect((await r.tugas.get(b.id))!.status).toBe("disetujui");
    expect((await r.tugas.get(c.id))!.status).toBe("dibatalkan");
    const rw = (await r.riwayat.list()).filter((x) => x.catatan === "Induk dibatalkan");
    expect(rw.map((x) => x.objekId).sort()).toEqual([a.id, c.id].sort());
    expect(rw.every((x) => x.ke === "dibatalkan" && x.pelaku === "pemilik")).toBe(true);
  });
  it("membatalkan sub-tugas tidak menyentuh yang lain", async () => {
    const p = await induk("dikerjakan");
    const a = (await buatSubTugas(r, sub(p.id)))!;
    await ubahStatusTugasPemilik(r, a.id, "dibatalkan");
    expect((await r.tugas.get(p.id))!.status).toBe("dikerjakan");
  });
});

describe("konten gambar menunggu copy disetujui", () => {
  const konten = (indukId: string) => ({ indukId, jenis: "konten gambar" as const, peran: "desainer" as const, judul: "Gambar", isi: "" });

  it("copy saudara belum disetujui: dikerjakan ditolak, baris tidak berubah", async () => {
    const p = await induk("dikerjakan");
    const c = (await buatSubTugas(r, sub(p.id)))!;
    const g = (await buatSubTugas(r, konten(p.id)))!;
    await ubahTugasAgen(r, c.id, { status: "dikerjakan" });
    await ubahTugasAgen(r, c.id, { status: "menunggu persetujuan" });
    await expect(ubahTugasAgen(r, g.id, { status: "dikerjakan" })).rejects.toThrow(
      PESAN_COPY,
    );
    expect((await r.tugas.get(g.id))!.status).toBe("antre");
  });

  it("copy disetujui atau dibatalkan, atau tanpa copy: boleh dikerjakan", async () => {
    const p = await induk("dikerjakan");
    const c1 = (await buatSubTugas(r, sub(p.id)))!;
    const c2 = (await buatSubTugas(r, { ...sub(p.id), judul: "Sub 2" }))!;
    const g = (await buatSubTugas(r, konten(p.id)))!;
    await r.tugas.update(c1.id, { status: "disetujui" });
    await r.tugas.update(c2.id, { status: "dibatalkan" });
    expect((await ubahTugasAgen(r, g.id, { status: "dikerjakan" }))!.status).toBe("dikerjakan");

    const q = await induk("dikerjakan");
    const g2 = (await buatSubTugas(r, konten(q.id)))!;
    expect((await ubahTugasAgen(r, g2.id, { status: "dikerjakan" }))!.status).toBe("dikerjakan");
  });

  it("copy di induk lain tidak menghalangi", async () => {
    const p = await induk("dikerjakan");
    const q = await induk("dikerjakan");
    await buatSubTugas(r, sub(q.id));
    const g = (await buatSubTugas(r, konten(p.id)))!;
    expect((await ubahTugasAgen(r, g.id, { status: "dikerjakan" }))!.status).toBe("dikerjakan");
  });
});

describe("ubah status / hasil", () => {
  it("agen dikerjakan → menunggu persetujuan: riwayat pelaku = peran tugas", async () => {
    const p = await induk("dikerjakan");
    const t = await ubahTugasAgen(r, p.id, { status: "menunggu persetujuan" });
    expect(t!.status).toBe("menunggu persetujuan");
    expect((await r.riwayat.list())[0]).toMatchObject({ dari: "dikerjakan", ke: "menunggu persetujuan", pelaku: "strategi" });
  });

  it("agen ke disetujui atau pada tugas menunggu persetujuan → ditolak, baris tidak berubah", async () => {
    const p = await induk("dikerjakan");
    const w = await induk("antre");
    await ubahTugasAgen(r, w.id, { status: "menunggu persetujuan" });
    const sebelum = gw.snapshot(CFG, "Tugas");
    await expect(ubahTugasAgen(r, p.id, { status: "disetujui" as never })).rejects.toThrow("Perubahan status tidak diizinkan");
    await expect(ubahTugasAgen(r, w.id, { status: "dikerjakan" })).rejects.toThrow("Perubahan status tidak diizinkan");
    await expect(ubahTugasAgen(r, w.id, { hasil: "x" })).rejects.toThrow(
      "Tugas sedang menunggu atau sudah selesai, tidak bisa diubah agen",
    );
    expect(gw.snapshot(CFG, "Tugas")).toEqual(sebelum);
    expect(await ubahTugasAgen(r, "tgs_hilang", { hasil: "x" })).toBeNull();
  });

  it("hasil saja tidak menulis riwayat", async () => {
    const p = await induk("dikerjakan");
    await ubahTugasAgen(r, p.id, { hasil: "selesai sebagian" });
    expect((await r.tugas.get(p.id))!.hasil).toBe("selesai sebagian");
    expect(await r.riwayat.list()).toHaveLength(0);
  });

  it("pemilik revisi tanpa catatan → ditolak; dengan catatan → catatanPemilik dan riwayat", async () => {
    const p = await induk("dikerjakan");
    await ubahTugasAgen(r, p.id, { status: "menunggu persetujuan" });
    await expect(ubahStatusTugasPemilik(r, p.id, "revisi")).rejects.toThrow("Catatan revisi wajib diisi");
    await expect(ubahStatusTugasPemilik(r, p.id, "revisi", "   ")).rejects.toThrow("Catatan revisi wajib diisi");
    await expect(ubahStatusTugasPemilik(r, p.id, "revisi", "x".repeat(1001))).rejects.toThrow(
      "Catatan revisi maksimal 1000 karakter",
    );
    const t = await ubahStatusTugasPemilik(r, p.id, "revisi", " perbaiki judul ");
    expect(t).toMatchObject({ status: "revisi", catatanPemilik: "perbaiki judul" });
    const rw = await r.riwayat.list();
    expect(rw[rw.length - 1]).toMatchObject({ dari: "menunggu persetujuan", ke: "revisi", pelaku: "pemilik", catatan: "perbaiki judul" });
  });

  it("pemilik: transisi terlarang ditolak, batalkan dan setujui diizinkan, id tak ada → null", async () => {
    const p = await induk("antre");
    await expect(ubahStatusTugasPemilik(r, p.id, "disetujui")).rejects.toThrow("Perubahan status tidak diizinkan");
    expect((await ubahStatusTugasPemilik(r, p.id, "dibatalkan"))!.status).toBe("dibatalkan");
    await expect(ubahStatusTugasPemilik(r, p.id, "dibatalkan")).rejects.toThrow("Perubahan status tidak diizinkan");
    expect(await ubahStatusTugasPemilik(r, "tgs_hilang", "dibatalkan")).toBeNull();
  });

  it("agen mengirim hasil saat revisi → berhasil, catatanPemilik tetap", async () => {
    const p = await induk("dikerjakan");
    await ubahTugasAgen(r, p.id, { status: "menunggu persetujuan" });
    await ubahStatusTugasPemilik(r, p.id, "revisi", "ulang");
    const t = await ubahTugasAgen(r, p.id, { hasil: "versi baru" });
    expect(t).toMatchObject({ hasil: "versi baru", catatanPemilik: "ulang", status: "revisi" });
  });
});

describe("aturan pengajuan konten gambar", () => {
  const PESAN = (id: string) =>
    `Unggah konten dulu lewat POST /api/agen/tugas/${id}/konten sebelum mengajukan persetujuan`;
  const kontenPada = (tugasId: string, dibuat: string) => ({
    id: "knt_" + dibuat, tugasId, versi: 1, ukuran: "1080x1080" as const, driveFileId: "f", namaFile: "n.png",
    tautanDesain: "", fotoDipakai: [], teksUtama: "t", judul: "j", deskripsi: "", cta: "c", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", dibuat,
  });
  const buat = async (jenis: "konten gambar" | "copy") => {
    const [t] = await r.tugas.createMany([
      { keputusanId: "k", indukId: "", programId: "sudan", jenis, peran: "desainer", judul: "J", isi: "", status: "dikerjakan" },
    ]);
    return t;
  };
  const revisi = (id: string, waktu: string) =>
    r.riwayat.append([{ waktu, objek: "tugas", objekId: id, dari: "menunggu persetujuan", ke: "revisi", pelaku: "pemilik", catatan: "x" }]);

  it("tanpa konten ditolak", async () => {
    const t = await buat("konten gambar");
    await expect(ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" })).rejects.toThrow(PESAN(t.id));
  });
  it("tanpa revisi, konten apa pun cukup", async () => {
    const t = await buat("konten gambar");
    await r.konten.appendMany([kontenPada(t.id, "2026-12-01T00:00:00.000Z")]);
    expect((await ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" }))!.status).toBe("menunggu persetujuan");
  });
  it("konten setelah revisi terakhir diizinkan", async () => {
    const t = await buat("konten gambar");
    await revisi(t.id, "2026-12-05T00:00:00.000Z");
    await r.konten.appendMany([kontenPada(t.id, "2026-12-06T00:00:00.000Z")]);
    expect((await ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" }))!.status).toBe("menunggu persetujuan");
  });
  it("konten lebih lama dari revisi terakhir ditolak", async () => {
    const t = await buat("konten gambar");
    await r.konten.appendMany([kontenPada(t.id, "2026-12-01T00:00:00.000Z")]);
    await revisi(t.id, "2026-12-05T00:00:00.000Z");
    await expect(ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" })).rejects.toThrow(PESAN(t.id));
  });
  it("jenis lain tidak terpengaruh", async () => {
    const t = await buat("copy");
    expect((await ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" }))!.status).toBe("menunggu persetujuan");
  });
});

describe("aturan tugas Meta", () => {
  const PESAN = (id: string) =>
    `Kirim aksi dulu lewat POST /api/agen/tugas/${id}/aksi sebelum mengajukan persetujuan`;
  const JENIS_META = ["iklan baru", "jeda iklan", "ubah anggaran"] as const;
  const buat = async (jenis: (typeof JENIS_META)[number], status: "dikerjakan" | "menunggu persetujuan" = "dikerjakan") => {
    const [t] = await r.tugas.createMany([
      { keputusanId: "k", indukId: "", programId: "sudan", jenis, peran: "pengelola iklan", judul: "J", isi: "", status },
    ]);
    return t;
  };
  const kirimAksi = (tugasId: string) =>
    r.aksi.simpanRencana({ tugasId, programId: "sudan", jenis: "jeda iklan", rincian: { level: "ad", targetId: "1", alasan: "x" } });
  const revisi = (id: string, waktu: string) =>
    r.riwayat.append([{ waktu, objek: "tugas", objekId: id, dari: "menunggu persetujuan", ke: "revisi", pelaku: "pemilik", catatan: "x" }]);

  it.each(JENIS_META)("%s tanpa aksi ditolak", async (jenis) => {
    const t = await buat(jenis);
    await expect(ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" })).rejects.toThrow(new AlurTidakBoleh(PESAN(t.id)));
    expect((await r.tugas.get(t.id))!.status).toBe("dikerjakan");
  });
  it("aksi tanpa revisi cukup", async () => {
    const t = await buat("jeda iklan");
    await kirimAksi(t.id);
    expect((await ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" }))!.status).toBe("menunggu persetujuan");
  });
  it("aksi yang diubah sebelum revisi terakhir ditolak; setelahnya diizinkan", async () => {
    const t = await buat("ubah anggaran");
    await kirimAksi(t.id); // diubah 2026-12-08T00:00:0x
    await revisi(t.id, "2026-12-09T00:00:00.000Z");
    await expect(ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" })).rejects.toThrow(PESAN(t.id));
    const u = await buat("iklan baru");
    await revisi(u.id, "2026-12-01T00:00:00.000Z");
    await kirimAksi(u.id);
    expect((await ubahTugasAgen(r, u.id, { status: "menunggu persetujuan" }))!.status).toBe("menunggu persetujuan");
  });
  it.each(["diarsipkan", "gagal", "selesai"] as const)(
    "aksi berstatus %s yang diubah setelah revisi terakhir tidak dihitung",
    async (status) => {
      const t = await buat("iklan baru");
      await revisi(t.id, "2026-12-01T00:00:00.000Z");
      const a = await kirimAksi(t.id);
      await r.aksi.ubah(a.id, { status });
      await expect(ubahTugasAgen(r, t.id, { status: "menunggu persetujuan" })).rejects.toThrow(
        new AlurTidakBoleh(PESAN(t.id)),
      );
    },
  );
  it("status dikerjakan dan hasil tidak butuh aksi", async () => {
    const t = await buat("iklan baru");
    expect((await ubahTugasAgen(r, t.id, { hasil: "draf" }))!.hasil).toBe("draf");
  });

  it.each(JENIS_META)("pemilik tidak bisa Setujui biasa untuk %s", async (jenis) => {
    const t = await buat(jenis, "menunggu persetujuan");
    await expect(ubahStatusTugasPemilik(r, t.id, "disetujui")).rejects.toThrow(
      new AlurTidakBoleh("Tugas Meta disetujui lewat tombol di kartu, bukan tombol Setujui"),
    );
    await expect(ubahStatusTugasPemilik(r, t.id, "disetujui", undefined, {})).rejects.toThrow(AlurTidakBoleh);
    expect((await r.tugas.get(t.id))!.status).toBe("menunggu persetujuan");
  });
  it("olehEksekusiMeta menyetujui dengan catatan di riwayat; revisi dan batal tetap biasa", async () => {
    const t = await buat("iklan baru", "menunggu persetujuan");
    const hasil = await ubahStatusTugasPemilik(r, t.id, "disetujui", undefined, {
      olehEksekusiMeta: true,
      catatan: "Iklan ditayangkan (ID 42)",
    });
    expect(hasil!.status).toBe("disetujui");
    const rw = await r.riwayat.list();
    expect(rw[rw.length - 1]).toMatchObject({ dari: "menunggu persetujuan", ke: "disetujui", pelaku: "pemilik", catatan: "Iklan ditayangkan (ID 42)" });
    const u = await buat("jeda iklan", "menunggu persetujuan");
    expect((await ubahStatusTugasPemilik(r, u.id, "revisi", "ganti target"))!.status).toBe("revisi");
    expect((await ubahStatusTugasPemilik(r, u.id, "dibatalkan"))!.status).toBe("dibatalkan");
  });
  it("jenis lain disetujui tanpa opsi; catatan opsi tetap masuk riwayat", async () => {
    const p = await induk("dikerjakan");
    await ubahTugasAgen(r, p.id, { status: "menunggu persetujuan" });
    await ubahStatusTugasPemilik(r, p.id, "disetujui", undefined, { catatan: "oke" });
    const rw = await r.riwayat.list();
    expect(rw[rw.length - 1]).toMatchObject({ ke: "disetujui", catatan: "oke" });
  });
});

describe("konten video: gerbang copy dan storyboard", () => {
  const mk = async (jenis: "copy" | "storyboard video" | "konten video", status: "antre" | "dikerjakan" | "menunggu persetujuan" | "revisi" | "disetujui" | "dibatalkan", indukId = "ind", keputusanId = "k") => {
    const [t] = await r.tugas.createMany([
      { keputusanId, indukId, programId: "sudan", jenis, peran: "video editor", judul: "J", isi: "", status },
    ]);
    return t;
  };
  const kontenPada = (tugasId: string, dibuat: string) => ({
    id: "knt_" + dibuat, tugasId, versi: 1, ukuran: "1080x1920" as const, driveFileId: "f", namaFile: "n.mp4",
    tautanDesain: "", fotoDipakai: [], teksUtama: "t", judul: "j", deskripsi: "", cta: "c", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", dibuat,
  });

  it("storyboard video ke dikerjakan: copy saudara belum disetujui ditolak", async () => {
    await mk("copy", "menunggu persetujuan");
    const sb = await mk("storyboard video", "antre");
    await expect(ubahTugasAgen(r, sb.id, { status: "dikerjakan" })).rejects.toThrow(PESAN_COPY);
    expect((await r.tugas.get(sb.id))!.status).toBe("antre");
  });
  it("konten video tanpa storyboard saudara ditolak", async () => {
    await mk("copy", "disetujui");
    const kv = await mk("konten video", "antre");
    await expect(ubahTugasAgen(r, kv.id, { status: "dikerjakan" })).rejects.toThrow(PESAN_STORYBOARD);
  });
  it("konten video dengan storyboard revisi saja atau dibatalkan saja ditolak", async () => {
    await mk("copy", "disetujui");
    await mk("storyboard video", "revisi");
    await mk("storyboard video", "dibatalkan");
    const kv = await mk("konten video", "antre");
    await expect(ubahTugasAgen(r, kv.id, { status: "dikerjakan" })).rejects.toThrow(PESAN_STORYBOARD);
  });
  it("konten video dengan copy belum disetujui ditolak", async () => {
    await mk("copy", "dikerjakan");
    await mk("storyboard video", "disetujui");
    const kv = await mk("konten video", "antre");
    await expect(ubahTugasAgen(r, kv.id, { status: "dikerjakan" })).rejects.toThrow(PESAN_COPY);
  });
  it("konten video dengan copy dan satu storyboard disetujui berhasil", async () => {
    await mk("copy", "disetujui");
    await mk("storyboard video", "disetujui");
    await mk("storyboard video", "revisi");
    const kv = await mk("konten video", "antre");
    expect((await ubahTugasAgen(r, kv.id, { status: "dikerjakan" }))!.status).toBe("dikerjakan");
  });
  it("storyboard di induk lain tidak dihitung", async () => {
    await mk("storyboard video", "disetujui", "lain");
    const kv = await mk("konten video", "antre");
    await expect(ubahTugasAgen(r, kv.id, { status: "dikerjakan" })).rejects.toThrow(PESAN_STORYBOARD);
  });
  it("pengajuan konten video: tanpa konten ditolak, dengan konten sesudah revisi diterima", async () => {
    await mk("storyboard video", "disetujui");
    const kv = await mk("konten video", "dikerjakan");
    await expect(ubahTugasAgen(r, kv.id, { status: "menunggu persetujuan" })).rejects.toThrow(
      `Unggah video dulu lewat POST /api/agen/tugas/${kv.id}/video sebelum mengajukan persetujuan`,
    );
    await r.riwayat.append([{ waktu: "2026-12-05T00:00:00.000Z", objek: "tugas", objekId: kv.id, dari: "menunggu persetujuan", ke: "revisi", pelaku: "pemilik", catatan: "x" }]);
    await r.konten.appendMany([kontenPada(kv.id, "2026-12-06T00:00:00.000Z")]);
    expect((await ubahTugasAgen(r, kv.id, { status: "menunggu persetujuan" }))!.status).toBe("menunggu persetujuan");
  });
  it("revisi lalu ajukan tanpa unggah baru ditolak", async () => {
    await mk("storyboard video", "disetujui");
    const kv = await mk("konten video", "dikerjakan");
    await r.konten.appendMany([kontenPada(kv.id, "2026-12-01T00:00:00.000Z")]);
    await r.riwayat.append([{ waktu: "2026-12-05T00:00:00.000Z", objek: "tugas", objekId: kv.id, dari: "menunggu persetujuan", ke: "revisi", pelaku: "pemilik", catatan: "x" }]);
    await expect(ubahTugasAgen(r, kv.id, { status: "menunggu persetujuan" })).rejects.toThrow(
      `Unggah video dulu lewat POST /api/agen/tugas/${kv.id}/video sebelum mengajukan persetujuan`,
    );
  });

  describe("pastikanStoryboardDisetujui", () => {
    it("tanpa id: butuh minimal satu storyboard saudara disetujui", async () => {
      const kv = await mk("konten video", "dikerjakan");
      await expect(pastikanStoryboardDisetujui(r, kv)).rejects.toThrow(PESAN_STORYBOARD);
      await mk("storyboard video", "disetujui");
      await expect(pastikanStoryboardDisetujui(r, kv)).resolves.toBeUndefined();
    });
    it("dengan id: harus saudara dan disetujui", async () => {
      const kv = await mk("konten video", "dikerjakan");
      const ok = await mk("storyboard video", "disetujui");
      const belum = await mk("storyboard video", "revisi");
      const lain = await mk("storyboard video", "disetujui", "lain");
      const pesan = "Storyboard tidak ditemukan atau belum disetujui";
      await expect(pastikanStoryboardDisetujui(r, kv, ok.id)).resolves.toBeUndefined();
      await expect(pastikanStoryboardDisetujui(r, kv, belum.id)).rejects.toThrow(pesan);
      await expect(pastikanStoryboardDisetujui(r, kv, lain.id)).rejects.toThrow(pesan);
      await expect(pastikanStoryboardDisetujui(r, kv, "sb_lain")).rejects.toThrow(pesan);
      await expect(pastikanStoryboardDisetujui(r, kv, kv.id)).rejects.toThrow(pesan);
    });

    describe("video varian memakai storyboard sehuruf", () => {
      const mkJ = async (
        jenis: "copy" | "storyboard video" | "konten video",
        status: "antre" | "revisi" | "disetujui",
        judul: string,
      ) => {
        const [t] = await r.tugas.createMany([
          { keputusanId: "k", indukId: "ind", programId: "sudan", jenis, peran: "video editor", judul, isi: "", status },
        ]);
        return t;
      };
      const pesan = "Storyboard tidak ditemukan atau belum disetujui";

      it("video B ditolak bila hanya storyboard A yang disetujui", async () => {
        await mkJ("copy", "disetujui", "Copy: Ramadan");
        await mkJ("storyboard video", "disetujui", "Storyboard varian A: Ramadan");
        await mkJ("storyboard video", "revisi", "Storyboard varian B: Ramadan");
        const vB = await mkJ("konten video", "antre", "Video varian B: Ramadan");
        await expect(pastikanStoryboardDisetujui(r, vB)).rejects.toThrow(PESAN_STORYBOARD);
        await expect(ubahTugasAgen(r, vB.id, { status: "dikerjakan" })).rejects.toThrow(PESAN_STORYBOARD);
        expect((await r.tugas.get(vB.id))!.status).toBe("antre");
      });
      it("video B dengan storyboardId A ditolak walau A disetujui", async () => {
        const sbA = await mkJ("storyboard video", "disetujui", "Storyboard varian A: Ramadan");
        await mkJ("storyboard video", "disetujui", "Storyboard varian B: Ramadan");
        const vB = await mkJ("konten video", "antre", "Video varian B: Ramadan");
        await expect(pastikanStoryboardDisetujui(r, vB, sbA.id)).rejects.toThrow(pesan);
      });
      it("video B diterima bila storyboard B disetujui", async () => {
        await mkJ("storyboard video", "disetujui", "Storyboard varian A: Ramadan");
        const sbB = await mkJ("storyboard video", "disetujui", "Storyboard varian B: Ramadan");
        const vB = await mkJ("konten video", "antre", "Video varian B: Ramadan");
        await expect(pastikanStoryboardDisetujui(r, vB)).resolves.toBeUndefined();
        await expect(pastikanStoryboardDisetujui(r, vB, sbB.id)).resolves.toBeUndefined();
      });
    });
  });
});

describe("pesanan konten", () => {
  const pesanan = {
    programId: "sudan",
    jenis: "konten gambar" as const,
    varian: 2,
    judul: "Konten Ramadan",
    brief: "Brief konten Ramadan untuk donatur usia 35-54, nada hangat.",
  };

  it("membuat keputusan terkonfirmasi, induk berisi brief, dan sub-tugas", async () => {
    const { keputusan, tugas } = await buatPesananKonten(r, pesanan);
    expect(keputusan.status).toBe("dikonfirmasi");
    expect(keputusan.oleh).toBe("pemilik");
    expect(keputusan.teks).toBe("Pesan konten: Konten Ramadan");
    expect(keputusan.rencana).toEqual([{ jenis: "umum", peran: "strategi", judul: "Konten Ramadan" }]);
    expect(tugas).toHaveLength(4);
    const induk = tugas.find((t) => t.indukId === "")!;
    expect(induk.isi).toBe(pesanan.brief);
    expect(tugas.filter((t) => t.indukId === "")).toHaveLength(1);
    const subs = tugas.filter((t) => t.indukId !== "");
    expect(subs).toHaveLength(3);
    expect(subs.every((t) => t.indukId === induk.id)).toBe(true);
    expect(tugas.every((t) => t.status === "antre" && t.programId === "sudan" && t.keputusanId === keputusan.id)).toBe(true);
  });

  it("menulis riwayat keputusan dan satu baris antre per tugas", async () => {
    const { keputusan, tugas } = await buatPesananKonten(r, pesanan);
    const rw = await r.riwayat.list();
    expect(rw.filter((x) => x.objekId === keputusan.id).map((x) => [x.dari, x.ke, x.pelaku])).toEqual([
      ["", "usulan", "pemilik"],
      ["usulan", "dikonfirmasi", "pemilik"],
    ]);
    const baris = rw.filter((x) => x.objek === "tugas");
    expect(baris).toHaveLength(4);
    expect(baris.every((x) => x.dari === "" && x.ke === "antre" && x.pelaku === "pemilik")).toBe(true);
    expect(baris.map((x) => x.objekId).sort()).toEqual(tugas.map((t) => t.id).sort());
  });

  it("gerbang copy tetap berlaku untuk sub gambar", async () => {
    const { tugas } = await buatPesananKonten(r, pesanan);
    const gambar = tugas.find((t) => t.jenis === "konten gambar")!;
    await expect(pastikanCopyDisetujui(r, gambar)).rejects.toThrow(PESAN_COPY);
  });

  it("gagal di tengah: pesan menunjuk keputusan, tidak ada tugas ganda saat dikonfirmasi", async () => {
    const asli = r.tugas.createMany.bind(r.tugas);
    let panggilan = 0;
    r.tugas.createMany = async (items) => {
      panggilan++;
      if (panggilan === 2) throw new Error("Sheets galat");
      return asli(items);
    };
    await expect(buatPesananKonten(r, pesanan)).rejects.toThrow(
      new AlurTidakBoleh('Pesanan belum lengkap. Periksa keputusan "Pesan konten: Konten Ramadan" di halaman Tugas'),
    );
    const [k] = await r.keputusan.list();
    expect(k.status).toBe("usulan");
    expect(await jmlTugas()).toBe(1);
    await konfirmasiKeputusan(r, k.id);
    expect(await jmlTugas()).toBe(1);
  });

  const PESAN_PERIKSA = 'Pesanan belum lengkap. Periksa keputusan "Pesan konten: Konten Ramadan" di halaman Tugas';
  const PESAN_TOLAK =
    'Pesanan belum lengkap. Tolak keputusan "Pesan konten: Konten Ramadan" di halaman Tugas lalu kirim ulang pesanan';
  const tangkap = async () => {
    try {
      await buatPesananKonten(r, pesanan);
    } catch (e) {
      return e as AlurTidakBoleh;
    }
    throw new Error("buatPesananKonten tidak gagal");
  };
  const gagalPada = (ke: number, galat: Error) => {
    const asli = r.tugas.createMany.bind(r.tugas);
    let panggilan = 0;
    r.tugas.createMany = async (items) => {
      panggilan++;
      if (panggilan === ke) throw galat;
      return asli(items);
    };
  };

  it("gagal sebelum ada tugas: pemilik diminta menolak lalu kirim ulang, galat asli jadi cause", async () => {
    const galat = new Error("Sheets galat");
    gagalPada(1, galat);
    const e = await tangkap();
    expect(e).toBeInstanceOf(AlurTidakBoleh);
    expect(e.message).toBe(PESAN_TOLAK);
    expect(e.cause).toBe(galat);
    expect(await jmlTugas()).toBe(0);
    const [k] = await r.keputusan.list();
    expect((await tolakKeputusan(r, k.id))!.status).toBe("ditolak");
  });

  it("gagal saat riwayat ditulis: belum ada tugas, pesan tolak", async () => {
    const galat = new Error("riwayat galat");
    r.riwayat.append = async () => {
      throw galat;
    };
    const e = await tangkap();
    expect(e.message).toBe(PESAN_TOLAK);
    expect(e.cause).toBe(galat);
  });

  it("gagal setelah induk dibuat: pesan periksa tetap, galat asli jadi cause", async () => {
    const galat = new Error("Sheets galat");
    gagalPada(2, galat);
    const e = await tangkap();
    expect(e).toBeInstanceOf(AlurTidakBoleh);
    expect(e.message).toBe(PESAN_PERIKSA);
    expect(e.cause).toBe(galat);
  });

  it("daftar tugas gagal dibaca saat menangani galat: pesan periksa", async () => {
    const galat = new Error("Sheets galat");
    gagalPada(1, galat);
    r.tugas.list = async () => {
      throw new Error("list galat");
    };
    const e = await tangkap();
    expect(e.message).toBe(PESAN_PERIKSA);
    expect(e.cause).toBe(galat);
  });

  it("gagal saat keputusan dibuat: galat asli diteruskan, tidak ada tugas", async () => {
    r.keputusan.create = async () => {
      throw new Error("galat asli");
    };
    await expect(buatPesananKonten(r, pesanan)).rejects.toThrow("galat asli");
    expect(await jmlTugas()).toBe(0);
  });
});
