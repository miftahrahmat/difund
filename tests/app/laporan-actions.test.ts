import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth", () => ({ auth: vi.fn() }));
vi.mock("../../src/lib/laporan/createRepo", () => ({ createLaporanRepo: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../src/lib/analisis/pemicu", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/analisis/pemicu")>()),
  picuAnalisis: vi.fn(),
}));
vi.mock("../../src/lib/meta/pantau", () => ({ fetchStrukturIklan: vi.fn() }));

import { jalankanAnalisis, ubahStatusLaporan } from "../../src/app/(admin)/laporan/actions";
import { auth } from "../../src/auth";
import { createLaporanRepo } from "../../src/lib/laporan/createRepo";
import { LaporanTidakBoleh } from "../../src/lib/laporan/repo";
import { revalidatePath } from "next/cache";
import { resetEnvCacheForTests } from "../../src/lib/env";
import type { LaporanStatus } from "../../src/lib/laporan/types";
import { picuAnalisis } from "../../src/lib/analisis/pemicu";
import { resetBatasUntukTes } from "../../src/lib/analisis/batas";
import { fetchStrukturIklan } from "../../src/lib/meta/pantau";
import type { StrukturKampanye } from "../../src/lib/meta/pantau";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const laporan = { update: vi.fn() };
const config = { listPrograms: vi.fn(), listKampanye: vi.fn() };
const picuMock = picuAnalisis as unknown as ReturnType<typeof vi.fn>;
const strukturMock = fetchStrukturIklan as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: "cfg",
    META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb",
    METABASE_API_KEY: "k",
    CRON_SECRET: "c",
    ANALISIS_TRIGGER_ID: "trig_abc123",
    ANALISIS_TRIGGER_TOKEN: "kunci",
  });
  resetEnvCacheForTests();
  laporan.update.mockReset().mockResolvedValue({ id: "lap_aaaaaaaa" });
  authMock.mockResolvedValue({ user: { email: "o@x.id" } });
  resetBatasUntukTes();
  config.listPrograms.mockReset().mockResolvedValue([
    { id: "p1", nama: "Program Satu", aktif: true },
    { id: "p2", nama: "Program Dua", aktif: true },
    { id: "p3", nama: "Program Mati", aktif: false },
  ]);
  config.listKampanye.mockReset().mockResolvedValue([
    { programId: "p1", metaCampaignId: "c1", nama: "K1" },
    { programId: "p1", metaCampaignId: "", nama: "K kosong" },
  ]);
  strukturMock.mockReset().mockResolvedValue([struktur("ACTIVE", "2026-12-08T10:00:00+0700")]);
  picuMock.mockReset().mockResolvedValue({ ok: true, sesiUrl: "https://claude.ai/code/session_1" });
  (createLaporanRepo as ReturnType<typeof vi.fn>).mockResolvedValue({ laporan, config });
});

function struktur(status: string, dibuat: string): StrukturKampanye {
  const iklan = { id: "ad1", nama: "Iklan", status, dibuat };
  return {
    id: "c1",
    nama: "K1",
    status: "ACTIVE",
    dibuat,
    anggaranHarianMeta: null,
    adset: [{ id: "as1", nama: "AS", status: "ACTIVE", dibuat, anggaranHarianMeta: null, iklan: [iklan] }],
  };
}

describe("ubahStatusLaporan", () => {
  it("bukan pemilik → Belum login dan repo tidak disentuh", async () => {
    authMock.mockResolvedValue(null);
    expect(await ubahStatusLaporan("lap_aaaaaaaa", "draf")).toEqual({ ok: false, error: "Belum login" });
    expect(createLaporanRepo).not.toHaveBeenCalled();
    expect(laporan.update).not.toHaveBeenCalled();
  });
  it("email lain → ditolak", async () => {
    authMock.mockResolvedValue({ user: { email: "lain@x.id" } });
    expect((await ubahStatusLaporan("lap_aaaaaaaa", "draf")).ok).toBe(false);
    expect(laporan.update).not.toHaveBeenCalled();
  });
  it("pemilik → update sebagai pemilik lalu revalidasi daftar dan detail", async () => {
    expect(await ubahStatusLaporan("lap_aaaaaaaa", "sudah dibahas")).toEqual({ ok: true });
    expect(laporan.update).toHaveBeenCalledWith("lap_aaaaaaaa", { status: "sudah dibahas" }, "pemilik");
    expect(revalidatePath).toHaveBeenCalledWith("/laporan");
    expect(revalidatePath).toHaveBeenCalledWith("/laporan/lap_aaaaaaaa");
  });
  it("status tak dikenal → ditolak tanpa menyentuh repo", async () => {
    const r = await ubahStatusLaporan("lap_aaaaaaaa", "hapus" as unknown as LaporanStatus);
    expect(r).toEqual({ ok: false, error: "Status tidak dikenal" });
    expect(laporan.update).not.toHaveBeenCalled();
  });
  it("laporan tidak ada", async () => {
    laporan.update.mockResolvedValue(null);
    expect(await ubahStatusLaporan("lap_x", "draf")).toEqual({ ok: false, error: "Laporan tidak ditemukan" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("LaporanTidakBoleh → pesannya", async () => {
    laporan.update.mockRejectedValue(new LaporanTidakBoleh("Perubahan status tidak diizinkan"));
    expect(await ubahStatusLaporan("lap_aaaaaaaa", "draf")).toEqual({
      ok: false,
      error: "Perubahan status tidak diizinkan",
    });
  });
  it("galat lain → pesan aman tanpa rahasia", async () => {
    laporan.update.mockRejectedValue(new Error("boom Bearer abcSECRET123"));
    const r = await ubahStatusLaporan("lap_aaaaaaaa", "draf");
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("SECRET123");
  });
});

describe("jalankanAnalisis", () => {
  const MENIT = 60 * 1000;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime("2026-12-11T03:00:00Z");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("bukan pemilik → Belum login dan repo tidak disentuh", async () => {
    authMock.mockResolvedValue(null);
    expect(await jalankanAnalisis({ program: "p1", periode: "7 hari" })).toEqual({ ok: false, error: "Belum login" });
    expect(createLaporanRepo).not.toHaveBeenCalled();
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("periode asing ditolak", async () => {
    const r = await jalankanAnalisis({ program: "p1", periode: "30 hari" as unknown as "7 hari" });
    expect(r).toEqual({ ok: false, error: "Periode tidak dikenal" });
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("variabel pemicu kosong → pesan Coolify", async () => {
    process.env.ANALISIS_TRIGGER_TOKEN = "";
    resetEnvCacheForTests();
    const r = await jalankanAnalisis({ program: "p1", periode: "7 hari" });
    expect(r).toEqual({
      ok: false,
      error: "Tombol belum disiapkan: isi ANALISIS_TRIGGER_ID dan ANALISIS_TRIGGER_TOKEN di Coolify",
    });
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("semua + sejak tayang ditolak", async () => {
    const r = await jalankanAnalisis({ program: "semua", periode: "sejak tayang" });
    expect(r).toEqual({ ok: false, error: "Pilih satu program untuk periode sejak iklan tayang" });
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("program tidak ada atau tidak aktif ditolak", async () => {
    const galat = { ok: false, error: "Program tidak ditemukan atau tidak aktif" };
    expect(await jalankanAnalisis({ program: "px", periode: "7 hari" })).toEqual(galat);
    expect(await jalankanAnalisis({ program: "p3", periode: "7 hari" })).toEqual(galat);
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("semua tanpa program aktif → Belum ada program aktif", async () => {
    config.listPrograms.mockResolvedValue([{ id: "p3", nama: "Program Mati", aktif: false }]);
    const r = await jalankanAnalisis({ program: "semua", periode: "7 hari" });
    expect(r).toEqual({ ok: false, error: "Belum ada program aktif" });
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("7 hari program valid → memicu dengan rentang kemarin", async () => {
    const r = await jalankanAnalisis({ program: "p1", periode: "7 hari" });
    expect(picuMock).toHaveBeenCalledWith(
      { program: "p1", periode: "7 hari", dari: "2026-12-04", sampai: "2026-12-10" },
      expect.objectContaining({ id: "trig_abc123", token: "kunci" }),
    );
    expect(r).toEqual({ ok: true, sesiUrl: "https://claude.ai/code/session_1" });
    expect(strukturMock).not.toHaveBeenCalled();
  });
  it("7 hari satu program tanpa kampanye Meta → ditolak sebelum kunci dan pemicu", async () => {
    config.listKampanye.mockResolvedValue([{ programId: "p1", metaCampaignId: "  ", nama: "K kosong" }]);
    const galat = { ok: false, error: "Program ini belum punya kampanye Meta" };
    expect(await jalankanAnalisis({ program: "p1", periode: "7 hari" })).toEqual(galat);
    // Tidak memakai kunci: panggilan kedua tetap ditolak karena kampanye, bukan karena batas waktu.
    expect(await jalankanAnalisis({ program: "p1", periode: "7 hari" })).toEqual(galat);
    expect(picuMock).not.toHaveBeenCalled();
    config.listKampanye.mockResolvedValue([]);
    expect(await jalankanAnalisis({ program: "p1", periode: "7 hari" })).toEqual(galat);
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("7 hari satu program dengan kampanye Meta → memicu seperti biasa", async () => {
    config.listKampanye.mockResolvedValue([{ programId: "p1", metaCampaignId: "c9", nama: "K9" }]);
    const r = await jalankanAnalisis({ program: "p1", periode: "7 hari" });
    expect(config.listKampanye).toHaveBeenCalledWith("p1");
    expect(r).toEqual({ ok: true, sesiUrl: "https://claude.ai/code/session_1" });
    expect(picuMock).toHaveBeenCalledTimes(1);
  });
  it("7 hari untuk semua program aktif → program 'semua'", async () => {
    const r = await jalankanAnalisis({ program: "semua", periode: "7 hari" });
    expect(r.ok).toBe(true);
    expect(picuMock).toHaveBeenCalledWith(
      { program: "semua", periode: "7 hari", dari: "2026-12-04", sampai: "2026-12-10" },
      expect.anything(),
    );
  });
  it("sejak tayang → dari tanggal dibuat iklan aktif terbaru (WIB)", async () => {
    const r = await jalankanAnalisis({ program: "p1", periode: "sejak tayang" });
    expect(strukturMock).toHaveBeenCalledWith(["c1"]);
    expect(picuMock).toHaveBeenCalledWith(
      { program: "p1", periode: "sejak tayang", dari: "2026-12-08", sampai: "2026-12-10" },
      expect.anything(),
    );
    expect(r.ok).toBe(true);
  });
  it("sejak tayang tanpa iklan aktif → galat periode, pemicu tidak dipanggil", async () => {
    strukturMock.mockResolvedValue([struktur("PAUSED", "2026-12-08T10:00:00+0700")]);
    const r = await jalankanAnalisis({ program: "p1", periode: "sejak tayang" });
    expect(r).toEqual({ ok: false, error: "Program ini belum punya iklan aktif" });
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("Meta gagal → pesan aman dan pemicu tidak dipanggil", async () => {
    strukturMock.mockRejectedValue(new Error("Meta API: boom Bearer abcSECRET123"));
    const r = await jalankanAnalisis({ program: "p1", periode: "sejak tayang" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.startsWith("Gagal membaca iklan dari Meta: ")).toBe(true);
    expect(JSON.stringify(r)).not.toContain("SECRET123");
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("klik ganda → ditahan, program lain boleh, boleh lagi setelah 10 menit", async () => {
    expect((await jalankanAnalisis({ program: "p1", periode: "7 hari" })).ok).toBe(true);
    picuMock.mockClear();

    const kedua = await jalankanAnalisis({ program: "p1", periode: "7 hari" });
    expect(kedua).toEqual({ ok: false, error: "Analisis ini baru dijalankan. Tunggu 10 menit lagi" });
    expect(picuMock).not.toHaveBeenCalled();

    expect((await jalankanAnalisis({ program: "p2", periode: "7 hari" })).ok).toBe(true);

    vi.advanceTimersByTime(4 * MENIT + 30_000);
    const sisa = await jalankanAnalisis({ program: "p1", periode: "7 hari" });
    expect(sisa).toEqual({ ok: false, error: "Analisis ini baru dijalankan. Tunggu 6 menit lagi" });

    picuMock.mockClear();
    vi.advanceTimersByTime(10 * MENIT);
    expect((await jalankanAnalisis({ program: "p1", periode: "7 hari" })).ok).toBe(true);
    expect(picuMock).toHaveBeenCalledTimes(1);
  });
  it("pemicu gagal → galatnya dikembalikan dan tidak terkunci", async () => {
    picuMock.mockResolvedValueOnce({ ok: false, error: "X" });
    expect(await jalankanAnalisis({ program: "p1", periode: "7 hari" })).toEqual({ ok: false, error: "X" });
    expect((await jalankanAnalisis({ program: "p1", periode: "7 hari" })).ok).toBe(true);
  });
  it("input palsu (null, undefined, angka) → ok:false tanpa melempar", async () => {
    for (const input of [null, undefined, 5, "x", {}]) {
      const r = await jalankanAnalisis(input as unknown as { program: string; periode: "7 hari" });
      expect(r).toEqual({ ok: false, error: "Periode tidak dikenal" });
    }
    expect(picuMock).not.toHaveBeenCalled();
    expect(config.listKampanye).not.toHaveBeenCalled();
  });
  it("program bukan string → tidak ditemukan, tanpa menyentuh repo, kunci, atau pemicu", async () => {
    for (const program of [{}, 5, null, undefined, ["p1"]]) {
      const r = await jalankanAnalisis({ program, periode: "7 hari" } as unknown as {
        program: string;
        periode: "7 hari";
      });
      expect(r).toEqual({ ok: false, error: "Program tidak ditemukan atau tidak aktif" });
    }
    const sejak = await jalankanAnalisis({ program: {}, periode: "sejak tayang" } as unknown as {
      program: string;
      periode: "7 hari";
    });
    expect(sejak).toEqual({ ok: false, error: "Program tidak ditemukan atau tidak aktif" });
    expect(createLaporanRepo).not.toHaveBeenCalled();
    expect(strukturMock).not.toHaveBeenCalled();
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("input palsu tanpa login → Belum login tanpa melempar", async () => {
    authMock.mockResolvedValue(null);
    const r = await jalankanAnalisis(null as unknown as { program: string; periode: "7 hari" });
    expect(r).toEqual({ ok: false, error: "Belum login" });
  });
  it("token tidak ikut dalam hasil", async () => {
    const r = await jalankanAnalisis({ program: "p1", periode: "7 hari" });
    expect(JSON.stringify(r)).not.toContain("kunci");
  });
});
