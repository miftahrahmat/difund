import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth", () => ({ auth: vi.fn() }));
vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  batalkanTugas,
  catatKeputusan,
  konfirmasiKeputusanAction,
  mintaRevisiTugas,
  pesanKonten,
  setujuiTugas,
  tolakKeputusanAction,
} from "../../src/app/(admin)/tugas/actions";
import { auth } from "../../src/auth";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";
import { revalidatePath } from "next/cache";
import type { Program } from "../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { AksiRepo } from "../../src/lib/aksi/repo";
import { KontenRepo } from "../../src/lib/konten/repo";
import { LaporanRepo } from "../../src/lib/laporan/repo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../src/lib/tugas/repo";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const createMock = createKerjaRepo as unknown as ReturnType<typeof vi.fn>;
const CFG = "cfg";
const rencana = [
  { jenis: "copy", peran: "copywriter", judul: "Copy iklan" },
  { jenis: "brief", peran: "strategi", judul: "Brief" },
];
const baru = { programId: "sudan", laporanId: "", rapatId: "", teks: "Tambah konten", kutipan: "", rencana };

function programContoh(id: string, aktif: boolean): Program {
  return {
    id,
    nama: id,
    spreadsheetId: "",
    metaAdAccountId: "",
    metaResultActionType: "",
    metabaseCardIds: [1],
    metabaseProgramParam: "",
    aktif,
    namaMitra: "",
    logoFileId: "",
    budgetIklan: null,
    tanggalMulaiIklan: "",
    folderKontenId: "",
    metaPageId: "",
    metaIgUserId: "",
    urlTujuan: "",
    agenUbahLangsung: false,
  } as Program;
}

let repos: {
  keputusan: KeputusanRepo;
  tugas: TugasRepo;
  riwayat: RiwayatRepo;
  laporan: LaporanRepo;
  konten: KontenRepo;
  aksi: AksiRepo;
  config: { listPrograms: () => Promise<Program[]> };
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: CFG,
    META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb",
    METABASE_API_KEY: "k",
    CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
  const gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  repos = {
    keputusan: new KeputusanRepo(gw, CFG),
    tugas: new TugasRepo(gw, CFG),
    riwayat: new RiwayatRepo(gw, CFG),
    laporan: new LaporanRepo(gw, CFG),
    konten: new KontenRepo(gw, CFG),
    aksi: new AksiRepo(gw, CFG),
    config: { listPrograms: async () => [programContoh("sudan", true), programContoh("lama", false)] },
  };
  authMock.mockResolvedValue({ user: { email: "o@x.id" } });
  createMock.mockResolvedValue(repos);
});

async function usulan() {
  return repos.keputusan.create({
    rapatId: "r1",
    rapatJudul: "Rapat",
    programId: "sudan",
    laporanId: "",
    teks: "Usulan agen",
    kutipan: "",
    rencana: rencana as never,
    status: "usulan",
    oleh: "agen",
  });
}
async function tugasDengan(status: "antre" | "menunggu persetujuan") {
  const [t] = await repos.tugas.createMany([
    { keputusanId: "kep_x", indukId: "", programId: "sudan", jenis: "copy", peran: "copywriter", judul: "T", isi: "" },
  ]);
  if (status !== "antre") await repos.tugas.update(t.id, { status });
  return t;
}

describe("semua action", () => {
  it("bukan pemilik → Belum login, createKerjaRepo tidak dipanggil", async () => {
    authMock.mockResolvedValue(null);
    const hasil = [
      await catatKeputusan(baru),
      await konfirmasiKeputusanAction("kep_aaaaaaaa", {}),
      await tolakKeputusanAction("kep_aaaaaaaa"),
      await setujuiTugas("tgs_aaaaaaaa"),
      await mintaRevisiTugas("tgs_aaaaaaaa", "ulang"),
      await batalkanTugas("tgs_aaaaaaaa"),
    ];
    for (const h of hasil) expect(h).toEqual({ ok: false, error: "Belum login" });
    expect(createMock).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("catatKeputusan", () => {
  it("menyimpan keputusan terkonfirmasi, mengembalikan id, merevalidasi", async () => {
    const r = await catatKeputusan(baru);
    expect(r.ok).toBe(true);
    const id = (r as { data: { id: string } }).data.id;
    expect((await repos.keputusan.get(id))?.status).toBe("dikonfirmasi");
    expect(await repos.tugas.list({ keputusanId: id })).toHaveLength(2);
    expect(revalidatePath).toHaveBeenCalledWith("/tugas");
    expect(revalidatePath).toHaveBeenCalledWith(`/tugas/keputusan/${id}`);
  });
  it("input tidak sah → pesan pertama, repo tidak disentuh", async () => {
    expect(await catatKeputusan({ ...baru, teks: "" })).toEqual({ ok: false, error: "Teks keputusan wajib diisi" });
    expect(createMock).not.toHaveBeenCalled();
  });
});

describe("konfirmasiKeputusanAction", () => {
  it("memakai edit yang sudah divalidasi lalu revalidatePath", async () => {
    const k = await usulan();
    const r = await konfirmasiKeputusanAction(k.id, { teks: "  Teks baru ", rencana: [rencana[0]] });
    expect(r).toEqual({ ok: true });
    const sesudah = await repos.keputusan.get(k.id);
    expect(sesudah?.teks).toBe("Teks baru");
    expect(sesudah?.status).toBe("dikonfirmasi");
    expect(await repos.tugas.list({ keputusanId: k.id })).toHaveLength(1);
    expect(revalidatePath).toHaveBeenCalledWith("/tugas");
    expect(revalidatePath).toHaveBeenCalledWith(`/tugas/keputusan/${k.id}`);
  });
  it("edit tidak sah → pesan pertama, tidak ada perubahan", async () => {
    const k = await usulan();
    expect(await konfirmasiKeputusanAction(k.id, { rencana: [] })).toEqual({
      ok: false,
      error: "Rencana minimal 1 item",
    });
    expect((await repos.keputusan.get(k.id))?.status).toBe("usulan");
  });
  it("sudah diproses → Keputusan sudah diproses", async () => {
    const k = await usulan();
    await konfirmasiKeputusanAction(k.id, {});
    expect(await konfirmasiKeputusanAction(k.id, {})).toEqual({ ok: false, error: "Keputusan sudah diproses" });
    expect(await repos.tugas.list({ keputusanId: k.id })).toHaveLength(2);
  });
  it("tidak ada → Tidak ditemukan", async () => {
    expect(await konfirmasiKeputusanAction("kep_zzzzzzzz", {})).toEqual({ ok: false, error: "Tidak ditemukan" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("tolakKeputusanAction", () => {
  it("menolak usulan", async () => {
    const k = await usulan();
    expect(await tolakKeputusanAction(k.id)).toEqual({ ok: true });
    expect((await repos.keputusan.get(k.id))?.status).toBe("ditolak");
    expect(revalidatePath).toHaveBeenCalledWith(`/tugas/keputusan/${k.id}`);
  });
  it("tidak ada → Tidak ditemukan", async () => {
    expect(await tolakKeputusanAction("kep_zzzzzzzz")).toEqual({ ok: false, error: "Tidak ditemukan" });
  });
});

describe("aksi tugas", () => {
  it("setujuiTugas pada tugas dikerjakan → tidak diizinkan", async () => {
    const t = await tugasDengan("antre");
    await repos.tugas.update(t.id, { status: "dikerjakan" });
    expect(await setujuiTugas(t.id)).toEqual({ ok: false, error: "Perubahan status tidak diizinkan" });
  });
  it("setujuiTugas menunggu persetujuan → disetujui, revalidasi tugas", async () => {
    const t = await tugasDengan("menunggu persetujuan");
    expect(await setujuiTugas(t.id)).toEqual({ ok: true });
    expect((await repos.tugas.get(t.id))?.status).toBe("disetujui");
    expect(revalidatePath).toHaveBeenCalledWith("/tugas");
    expect(revalidatePath).toHaveBeenCalledWith(`/tugas/${t.id}`);
  });
  it("mintaRevisiTugas dengan catatan kosong → Catatan revisi wajib diisi", async () => {
    const t = await tugasDengan("menunggu persetujuan");
    expect(await mintaRevisiTugas(t.id, "   ")).toEqual({ ok: false, error: "Catatan revisi wajib diisi" });
    expect((await repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
  });
  it("mintaRevisiTugas dengan catatan → revisi", async () => {
    const t = await tugasDengan("menunggu persetujuan");
    expect(await mintaRevisiTugas(t.id, "Ganti sudut pandang")).toEqual({ ok: true });
    const sesudah = await repos.tugas.get(t.id);
    expect(sesudah?.status).toBe("revisi");
    expect(sesudah?.catatanPemilik).toBe("Ganti sudut pandang");
  });
  it("batalkanTugas dari antre", async () => {
    const t = await tugasDengan("antre");
    expect(await batalkanTugas(t.id)).toEqual({ ok: true });
    expect((await repos.tugas.get(t.id))?.status).toBe("dibatalkan");
  });
  it("tugas tidak ada → Tidak ditemukan", async () => {
    expect(await batalkanTugas("tgs_zzzzzzzz")).toEqual({ ok: false, error: "Tidak ditemukan" });
  });
});

describe("galat lain", () => {
  it("pesan aman tanpa spreadsheetId atau token", async () => {
    createMock.mockRejectedValue(new Error("boom Bearer abcSECRET123 spreadsheets/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"));
    for (const r of [await tolakKeputusanAction("kep_aaaaaaaa"), await batalkanTugas("tgs_aaaaaaaa"), await catatKeputusan(baru)]) {
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toContain("SECRET123");
      expect(JSON.stringify(r)).not.toContain("1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789");
    }
  });
});

describe("tugas Meta: iklan PAUSED diarsipkan dulu saat revisi atau batal", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const pasangFetch = (body: unknown, status = 200) => {
    fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetchMock);
  };
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function iklanDisiapkan() {
    const [t] = await repos.tugas.createMany([
      {
        keputusanId: "kep_x", indukId: "", programId: "sudan", jenis: "iklan baru", peran: "pengelola iklan",
        judul: "Iklan", isi: "", status: "menunggu persetujuan",
      },
    ]);
    const a = await repos.aksi.simpanRencana({
      tugasId: t.id,
      programId: "sudan",
      jenis: "iklan baru",
      rincian: { kontenTugasId: "tgs_k", versi: 1, adsetId: "555", namaIklan: "Iklan", urlTujuan: "", cta: "DONATE_NOW" },
    });
    await repos.aksi.ubah(a.id, { status: "disiapkan", meta: { creativeId: "cr1", adId: "ad1" } });
    return t;
  }
  const panggilanArsip = () =>
    fetchMock.mock.calls.map(([u, init]) => [
      new URL(String(u)).pathname.split("/").pop(),
      (init as RequestInit).method,
      new URLSearchParams(String((init as RequestInit).body)).get("status"),
    ]);

  it("mintaRevisiTugas: POST <adId> status=ARCHIVED, aksi diarsipkan, tugas revisi", async () => {
    pasangFetch({ success: true });
    const t = await iklanDisiapkan();
    expect(await mintaRevisiTugas(t.id, "Ganti ad set")).toEqual({ ok: true });
    expect(panggilanArsip()).toEqual([["ad1", "POST", "ARCHIVED"]]);
    expect((await repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
    expect((await repos.tugas.get(t.id))?.status).toBe("revisi");
  });

  it("batalkanTugas: arsip dulu, lalu dibatalkan", async () => {
    pasangFetch({ success: true });
    const t = await iklanDisiapkan();
    expect(await batalkanTugas(t.id)).toEqual({ ok: true });
    expect(panggilanArsip()).toEqual([["ad1", "POST", "ARCHIVED"]]);
    expect((await repos.aksi.getByTugas(t.id))?.status).toBe("diarsipkan");
    expect((await repos.tugas.get(t.id))?.status).toBe("dibatalkan");
  });

  it("pengarsipan gagal → galat jelas, tugas dan aksi tidak berubah", async () => {
    pasangFetch({ error: { message: "Permissions error", code: 200 } }, 400);
    const t = await iklanDisiapkan();
    for (const r of [await mintaRevisiTugas(t.id, "Ganti ad set"), await batalkanTugas(t.id)]) {
      expect(r).toEqual({ ok: false, error: "Gagal mengarsipkan iklan di Meta: Meta API: Permissions error (kode 200)" });
    }
    expect((await repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
    expect((await repos.aksi.getByTugas(t.id))?.status).toBe("disiapkan");
  });

  async function indukDenganAnak() {
    const [induk] = await repos.tugas.createMany([
      { keputusanId: "kep_x", indukId: "", programId: "sudan", jenis: "umum", peran: "strategi", judul: "Induk", isi: "" },
    ]);
    const [anak] = await repos.tugas.createMany([
      {
        keputusanId: "kep_x", indukId: induk.id, programId: "sudan", jenis: "iklan baru", peran: "pengelola iklan",
        judul: "Iklan anak", isi: "", status: "menunggu persetujuan",
      },
    ]);
    const a = await repos.aksi.simpanRencana({
      tugasId: anak.id,
      programId: "sudan",
      jenis: "iklan baru",
      rincian: { kontenTugasId: "tgs_k", versi: 1, adsetId: "555", namaIklan: "Iklan", urlTujuan: "", cta: "DONATE_NOW" },
    });
    await repos.aksi.ubah(a.id, { status: "disiapkan", meta: { creativeId: "cr1", adId: "ad1" } });
    return { induk, anak };
  }

  it("batalkan induk: iklan PAUSED sub-tugas Meta diarsipkan dulu, lalu induk dan anak dibatalkan", async () => {
    pasangFetch({ success: true });
    const { induk, anak } = await indukDenganAnak();
    expect(await batalkanTugas(induk.id)).toEqual({ ok: true });
    expect(panggilanArsip()).toEqual([["ad1", "POST", "ARCHIVED"]]);
    expect((await repos.aksi.getByTugas(anak.id))?.status).toBe("diarsipkan");
    expect((await repos.tugas.get(induk.id))?.status).toBe("dibatalkan");
    expect((await repos.tugas.get(anak.id))?.status).toBe("dibatalkan");
  });

  it("batalkan induk: pengarsipan anak gagal → seluruh pembatalan dibatalkan", async () => {
    pasangFetch({ error: { message: "Permissions error", code: 200 } }, 400);
    const { induk, anak } = await indukDenganAnak();
    expect(await batalkanTugas(induk.id)).toEqual({
      ok: false,
      error: "Gagal mengarsipkan iklan di Meta: Meta API: Permissions error (kode 200)",
    });
    expect((await repos.tugas.get(induk.id))?.status).toBe("antre");
    expect((await repos.tugas.get(anak.id))?.status).toBe("menunggu persetujuan");
    expect((await repos.aksi.getByTugas(anak.id))?.status).toBe("disiapkan");
  });

  it("batalkan induk: anak sedang diproses (kunci segar) → ditolak, tanpa panggilan Meta", async () => {
    pasangFetch({ success: true });
    const { induk, anak } = await indukDenganAnak();
    const a = await repos.aksi.getByTugas(anak.id);
    await repos.aksi.ubah(a!.id, { status: "diproses" });
    expect(await batalkanTugas(induk.id)).toEqual({ ok: false, error: "Sedang diproses, tunggu sebentar" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await repos.tugas.get(anak.id))?.status).toBe("menunggu persetujuan");
  });

  const PESAN_TUNTASKAN = (judul: string, tombol: string) =>
    `Aksi untuk "${judul}" sudah dijalankan di Meta, tetapi tugasnya belum tuntas. Tekan ${tombol} untuk menuntaskan tugas dulu, baru revisi atau batalkan.`;

  it("aksi selesai tetapi tugas masih menunggu: revisi dan batal ditolak, tanpa panggilan Meta", async () => {
    pasangFetch({ success: true });
    const t = await iklanDisiapkan();
    const a = await repos.aksi.getByTugas(t.id);
    await repos.aksi.ubah(a!.id, { status: "selesai" });
    const galat = { ok: false, error: PESAN_TUNTASKAN("Iklan", "Tayangkan") };
    expect(await mintaRevisiTugas(t.id, "Ganti")).toEqual(galat);
    expect(await batalkanTugas(t.id)).toEqual(galat);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
    expect((await repos.aksi.getByTugas(t.id))?.status).toBe("selesai");
  });

  it("jeda iklan selesai tetapi tugas masih menunggu: pesan menyebut Setujui & jalankan", async () => {
    pasangFetch({ success: true });
    const [t] = await repos.tugas.createMany([
      { keputusanId: "kep_x", indukId: "", programId: "sudan", jenis: "jeda iklan", peran: "pengelola iklan", judul: "Jeda", isi: "", status: "menunggu persetujuan" },
    ]);
    const a = await repos.aksi.simpanRencana({
      tugasId: t.id, programId: "sudan", jenis: "jeda iklan", rincian: { level: "ad", targetId: "888", alasan: "x" },
    });
    await repos.aksi.ubah(a.id, { status: "selesai" });
    expect(await mintaRevisiTugas(t.id, "Ganti")).toEqual({ ok: false, error: PESAN_TUNTASKAN("Jeda", "Setujui & jalankan") });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("kampanye baru selesai tetapi tugas masih menunggu: pesan menyebut Tayangkan", async () => {
    pasangFetch({ success: true });
    const [t] = await repos.tugas.createMany([
      { keputusanId: "kep_x", indukId: "", programId: "sudan", jenis: "kampanye baru", peran: "pengelola iklan", judul: "Kampanye", isi: "", status: "menunggu persetujuan" },
    ]);
    const a = await repos.aksi.simpanRencana({
      tugasId: t.id, programId: "sudan", jenis: "kampanye baru",
      rincian: {
        kampanye: { nama: "K", anggaranHarian: 100000, acuanAdsetId: "601", alasan: "x" },
        adset: [{ nama: "A", umurMin: 25, umurMaks: 65, gender: "semua", penempatan: "otomatis" }],
        iklan: [], urlTujuan: "",
      },
    });
    await repos.aksi.ubah(a.id, { status: "selesai", meta: { kampanyeId: "kp1" } });
    expect(await mintaRevisiTugas(t.id, "Ganti")).toEqual({ ok: false, error: PESAN_TUNTASKAN("Kampanye", "Tayangkan") });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("batalkan induk: anak Meta dengan aksi selesai tetapi tugas masih menunggu → seluruh pembatalan ditolak", async () => {
    pasangFetch({ success: true });
    const { induk, anak } = await indukDenganAnak();
    const a = await repos.aksi.getByTugas(anak.id);
    await repos.aksi.ubah(a!.id, { status: "selesai" });
    expect(await batalkanTugas(induk.id)).toEqual({ ok: false, error: PESAN_TUNTASKAN("Iklan anak", "Tayangkan") });
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await repos.tugas.get(induk.id))?.status).toBe("antre");
    expect((await repos.tugas.get(anak.id))?.status).toBe("menunggu persetujuan");
  });

  it("revisi tanpa catatan ditolak sebelum menyentuh Meta", async () => {
    pasangFetch({ success: true });
    const t = await iklanDisiapkan();
    expect(await mintaRevisiTugas(t.id, "  ")).toEqual({ ok: false, error: "Catatan revisi wajib diisi" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await repos.aksi.getByTugas(t.id))?.status).toBe("disiapkan");
  });

  it("tugas Meta tetap tidak bisa disetujui lewat tombol Setujui biasa, tanpa panggilan Meta", async () => {
    pasangFetch({ success: true });
    const t = await iklanDisiapkan();
    expect(await setujuiTugas(t.id)).toEqual({
      ok: false,
      error: "Tugas Meta disetujui lewat tombol di kartu, bukan tombol Setujui",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("pesanKonten", () => {
  const pesanan = {
    programId: "sudan",
    jenis: "konten gambar",
    varian: 2,
    judul: "Konten Ramadan",
    brief: "Brief konten Ramadan untuk donatur usia 35-54, nada hangat.",
  };

  it("tanpa login ditolak dan tidak membuat keputusan", async () => {
    authMock.mockResolvedValue(null);
    expect(await pesanKonten(pesanan)).toEqual({ ok: false, error: "Belum login" });
    expect(await repos.keputusan.list()).toHaveLength(0);
  });

  it("input valid membuat keputusan dan menyegarkan halaman", async () => {
    const hasil = await pesanKonten(pesanan);
    expect(hasil.ok).toBe(true);
    const [k] = await repos.keputusan.list();
    expect(hasil).toEqual({ ok: true, data: { id: k.id } });
    expect(revalidatePath).toHaveBeenCalledWith("/tugas");
    expect(revalidatePath).toHaveBeenCalledWith(`/tugas/keputusan/${k.id}`);
  });

  it.each(["lama", "xx"])("program %s ditolak", async (programId) => {
    expect(await pesanKonten({ ...pesanan, programId })).toEqual({
      ok: false,
      error: "Program tidak ditemukan atau tidak aktif",
    });
    expect(await repos.keputusan.list()).toHaveLength(0);
  });

  it.each([null, 5, [], { jenis: "poster" }])("input tidak valid %j tidak melempar", async (input) => {
    const hasil = await pesanKonten(input);
    expect(hasil.ok).toBe(false);
  });

  it("gagal di tengah: pesan AlurTidakBoleh diteruskan apa adanya", async () => {
    const asli = repos.tugas.createMany.bind(repos.tugas);
    let panggilan = 0;
    repos.tugas.createMany = async (items) => {
      panggilan++;
      if (panggilan === 2) throw new Error("Sheets galat");
      return asli(items);
    };
    expect(await pesanKonten(pesanan)).toEqual({
      ok: false,
      error: 'Pesanan belum lengkap. Periksa keputusan "Pesan konten: Konten Ramadan" di halaman Tugas',
    });
  });
});
