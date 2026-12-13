import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AksiRepo } from "../../../src/lib/aksi/repo";
import {
  UsulanDitolak,
  buatUsulan,
  keputusanDariPemantauan,
  parseUsulan,
  targetKunci,
  tugasDariPemantauan,
} from "../../../src/lib/aksi/usulan";
import { AksiDitolak } from "../../../src/lib/aksi/validasi";
import type { Program } from "../../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { KontenRepo } from "../../../src/lib/konten/repo";
import { LaporanRepo } from "../../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../../src/lib/tugas/repo";

const CFG = "cfg";
const saved = { ...process.env };

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "", urlTujuan: "",
  agenUbahLangsung: false,
};

const RUTE: [string, unknown, number?][] = [
  ["/888?fields=campaign_id", { campaign_id: "1", name: "Iklan A", effective_status: "ACTIVE" }],
  ["/889?fields=campaign_id", { campaign_id: "9", name: "Iklan lain", effective_status: "ACTIVE" }],
  ["/555?fields=campaign_id", { campaign_id: "1", name: "AS 1", effective_status: "ACTIVE" }],
  ["/555?fields=name,daily_budget", { name: "AS 1", daily_budget: "300000" }],
  ["/555?fields=name,effective_status,campaign_id,targeting", { name: "AS 1", campaign_id: "1", targeting: { age_min: 25, age_max: 65 } }],
  ["/1?fields=id,name", { id: "1", name: "K1", effective_status: "PAUSED" }],
  ["act_77?fields=currency", { currency: "IDR" }],
];
const fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
  const url = decodeURIComponent(String(u));
  const r = RUTE.find(([k]) => url.includes(k));
  if (!r) throw new Error(`tak terduga: ${url} ${init?.method ?? "GET"}`);
  return new Response(JSON.stringify(r[1]), { status: r[2] ?? 200 });
});

let gw: FakeSheetsGateway;
let d: Parameters<typeof buatUsulan>[0];

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
  gw = new FakeSheetsGateway();
  const repos = {
    keputusan: new KeputusanRepo(gw, CFG),
    tugas: new TugasRepo(gw, CFG),
    riwayat: new RiwayatRepo(gw, CFG),
    laporan: new LaporanRepo(gw, CFG),
    konten: new KontenRepo(gw, CFG),
    aksi: new AksiRepo(gw, CFG),
  };
  d = {
    konten: repos.konten,
    tugas: repos.tugas,
    config: {
      listKampanye: vi.fn(async (pid?: string) => (pid === "sudan" ? [{ programId: "sudan", metaCampaignId: "1", nama: "K1" }] : [])),
    } as never,
    fetchImpl: fetchMock as unknown as typeof fetch,
    sisaBudget: vi.fn(async () => 10_000_000),
    repos,
  };
});
afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

const jeda = (patch: Record<string, unknown> = {}) => ({
  jenis: "jeda iklan" as const,
  judul: "Jeda ad set AS 1",
  isi: "CPR 7 hari 2× target",
  aksi: { level: "adset", targetId: "555", alasan: "CPR 7 hari Rp 90.000, target Rp 45.000", ...patch },
});
const posts = () => fetchMock.mock.calls.filter(([, init]) => (init?.method ?? "GET") !== "GET");

describe("targetKunci", () => {
  it("jeda dan anggaran memakai targetId; target memakai adsetId; lainnya null", () => {
    expect(targetKunci({ level: "ad", targetId: "888", alasan: "x" })).toBe("888");
    expect(targetKunci({ level: "adset", targetId: "555", anggaranHarianBaru: 1, alasan: "x" })).toBe("555");
    expect(targetKunci({ adsetId: "556", target: { umurMin: 30 }, alasan: "x" })).toBe("556");
    expect(
      targetKunci({ kontenTugasId: "k", versi: 1, adsetId: "555", namaIklan: "n", urlTujuan: "", cta: "DONATE_NOW" }),
    ).toBeNull();
    expect(
      targetKunci({
        kampanye: { nama: "K", anggaranHarian: 100000, acuanAdsetId: "555", alasan: "x" },
        adset: [],
        iklan: [],
        urlTujuan: "",
      }),
    ).toBeNull();
  });
});

describe("parseUsulan", () => {
  it("jenis, judul ≤160, isi ≤2000 opsional; data pribadi ditolak", () => {
    expect(parseUsulan({ jenis: "jeda iklan", judul: " J ", aksi: { a: 1 } })).toEqual({
      ok: true,
      data: { jenis: "jeda iklan", judul: "J", isi: "", aksi: { a: 1 } },
    });
    expect(parseUsulan({ jenis: "iklan baru", judul: "J", aksi: {} })).toEqual({
      ok: false,
      error: "Jenis usulan harus jeda iklan, ubah anggaran, atau ubah target",
    });
    expect(parseUsulan({ jenis: "jeda iklan", judul: "x".repeat(161), aksi: {} })).toEqual({
      ok: false,
      error: "Judul maksimal 160 karakter",
    });
    expect(parseUsulan({ jenis: "jeda iklan", judul: "J", isi: "x".repeat(2001), aksi: {} })).toEqual({
      ok: false,
      error: "Isi maksimal 2000 karakter",
    });
    expect(parseUsulan({ jenis: "jeda iklan", judul: "Hubungi a@b.co", aksi: {} })).toEqual({
      ok: false,
      error: "Isi tidak boleh memuat email atau nomor telepon",
    });
    expect(parseUsulan({ jenis: "jeda iklan", judul: "J", isi: "telp 081234567890", aksi: {} })).toEqual({
      ok: false,
      error: "Isi tidak boleh memuat email atau nomor telepon",
    });
    expect(parseUsulan({ jenis: "jeda iklan", judul: "J" })).toEqual({ ok: false, error: "Aksi wajib diisi" });
    expect(parseUsulan(null)).toMatchObject({ ok: false });
  });
});

describe("buatUsulan", () => {
  it("usulan sah: tugas tingkat atas menunggu persetujuan dengan aksi rencana; riwayat pelaku pengelola iklan", async () => {
    const { tugas, aksi } = await buatUsulan(d, program, jeda());
    expect(tugas).toMatchObject({
      keputusanId: "",
      indukId: "",
      programId: "sudan",
      jenis: "jeda iklan",
      peran: "pengelola iklan",
      judul: "Jeda ad set AS 1",
      isi: "CPR 7 hari 2× target",
      status: "menunggu persetujuan",
      hasil: "CPR 7 hari Rp 90.000, target Rp 45.000",
    });
    expect(aksi).toMatchObject({
      tugasId: tugas.id,
      programId: "sudan",
      jenis: "jeda iklan",
      status: "rencana",
      rincian: { level: "adset", targetId: "555", alasan: "CPR 7 hari Rp 90.000, target Rp 45.000", nyalakan: false },
    });
    expect(await d.repos.tugas.get(tugas.id)).toEqual(tugas);
    expect(await d.repos.aksi.getByTugas(tugas.id)).toEqual(aksi);
    const riwayat = await d.repos.riwayat.list({ objekId: [tugas.id] });
    expect(riwayat).toEqual([
      expect.objectContaining({ objek: "tugas", dari: "", ke: "menunggu persetujuan", pelaku: "pengelola iklan" }),
    ]);
    expect(posts()).toEqual([]);
  });

  it.each([
    ["jeda kampanye", { jenis: "jeda iklan" as const, aksi: { level: "campaign", targetId: "1", alasan: "Boros" } }],
    ["nyalakan kembali", { jenis: "jeda iklan" as const, aksi: { level: "ad", targetId: "888", alasan: "Pulih", nyalakan: true } }],
    ["ubah anggaran > 20%", { jenis: "ubah anggaran" as const, aksi: { level: "adset", targetId: "555", anggaranHarianBaru: 500000, alasan: "Menang" } }],
    ["ubah target", { jenis: "ubah target" as const, aksi: { adsetId: "555", target: { umurMin: 30 }, alasan: "Umur muda tidak donasi" } }],
  ])("menerima %s (permintaan yang ditolak 403 di perubahan langsung)", async (_n, x) => {
    const { tugas, aksi } = await buatUsulan(d, program, { ...x, judul: "Usulan", isi: "" });
    expect(tugas).toMatchObject({ jenis: x.jenis, status: "menunggu persetujuan" });
    expect(aksi).toMatchObject({ jenis: x.jenis, status: "rencana", rincian: x.aksi });
    expect(posts()).toEqual([]);
  });

  it("rincian tidak sah → 400, tanpa tugas dan tanpa panggilan Meta", async () => {
    const p = buatUsulan(d, program, jeda({ level: "iklan" }));
    await expect(p).rejects.toThrow(new UsulanDitolak("Level harus campaign, adset, atau ad", 400));
    await expect(p).rejects.toMatchObject({ status: 400 });
    expect(await d.repos.tugas.list()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("data pribadi di alasan → 400", async () => {
    await expect(buatUsulan(d, program, jeda({ alasan: "Kata a@b.co" }))).rejects.toMatchObject({
      status: 400,
      message: "Isi tidak boleh memuat email atau nomor telepon",
    });
  });

  it("validasi gagal (target bukan milik program) → AksiDitolak, tanpa tugas", async () => {
    const p = buatUsulan(d, program, jeda({ level: "ad", targetId: "889" }));
    await expect(p).rejects.toThrow(new AksiDitolak("Target bukan milik kampanye program ini"));
    expect(await d.repos.tugas.list()).toEqual([]);
    expect(await d.repos.aksi.list()).toEqual([]);
  });

  it("usulan dobel untuk objek yang sama → 409; setelah tugas lama disetujui, usulan baru diterima", async () => {
    const { tugas: lama } = await buatUsulan(d, program, jeda());
    const p = buatUsulan(d, program, jeda({ alasan: "Pagi berikutnya" }));
    await expect(p).rejects.toThrow(new UsulanDitolak(`Usulan untuk objek ini masih menunggu (${lama.id})`, 409));
    await expect(p).rejects.toMatchObject({ status: 409 });
    expect(await d.repos.tugas.list()).toHaveLength(1);

    await d.repos.tugas.update(lama.id, { status: "disetujui" });
    const { tugas: baru } = await buatUsulan(d, program, jeda({ alasan: "Pagi berikutnya" }));
    expect(baru.id).not.toBe(lama.id);
  });

  it("dobel lintas jenis: ubah anggaran terbuka pada ad set yang sama menolak jeda; setelah dibatalkan diterima", async () => {
    const { tugas: lama } = await buatUsulan(d, program, {
      jenis: "ubah anggaran",
      judul: "Naikkan AS 1",
      isi: "",
      aksi: { level: "adset", targetId: "555", anggaranHarianBaru: 500000, alasan: "Menang" },
    });
    await expect(buatUsulan(d, program, jeda())).rejects.toMatchObject({ status: 409 });
    await d.repos.tugas.update(lama.id, { status: "dibatalkan" });
    await expect(buatUsulan(d, program, jeda())).resolves.toBeTruthy();
  });

  it("objek lain, program lain, atau tugas bukan Meta tidak menghalangi", async () => {
    await buatUsulan(d, program, jeda({ level: "ad", targetId: "888" }));
    await d.repos.tugas.createMany([
      { keputusanId: "k", indukId: "", programId: "sudan", jenis: "copy", peran: "copywriter", judul: "C", isi: "", status: "dikerjakan" },
    ]);
    const [lain] = await d.repos.tugas.createMany([
      { keputusanId: "", indukId: "", programId: "gaza", jenis: "jeda iklan", peran: "pengelola iklan", judul: "G", isi: "", status: "menunggu persetujuan" },
    ]);
    await d.repos.aksi.simpanRencana({
      tugasId: lain.id, programId: "gaza", jenis: "jeda iklan", rincian: { level: "adset", targetId: "555", alasan: "x" },
    });
    await expect(buatUsulan(d, program, jeda())).resolves.toBeTruthy();
  });
});

describe("label pemantauan", () => {
  const t = (p: Record<string, unknown>) => ({ jenis: "jeda iklan" as const, keputusanId: "", indukId: "", ...p });
  it("tugas Meta tanpa keputusan dan tanpa induk", () => {
    expect(tugasDariPemantauan(t({}))).toBe(true);
    expect(tugasDariPemantauan(t({ keputusanId: "kep_1" }))).toBe(false);
    expect(tugasDariPemantauan(t({ indukId: "tgs_1" }))).toBe(false);
    expect(tugasDariPemantauan(t({ jenis: "copy" }))).toBe(false);
  });
  it("keputusan dengan rapatId berawalan pemantauan-", () => {
    expect(keputusanDariPemantauan({ rapatId: "pemantauan-2026-12-13" })).toBe(true);
    expect(keputusanDariPemantauan({ rapatId: "rapat-2026-12-13" })).toBe(false);
    expect(keputusanDariPemantauan({ rapatId: "" })).toBe(false);
  });
});
