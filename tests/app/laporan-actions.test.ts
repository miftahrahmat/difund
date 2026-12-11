import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth", () => ({ auth: vi.fn() }));
vi.mock("../../src/lib/laporan/createRepo", () => ({ createLaporanRepo: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { ubahStatusLaporan } from "../../src/app/(admin)/laporan/actions";
import { auth } from "../../src/auth";
import { createLaporanRepo } from "../../src/lib/laporan/createRepo";
import { LaporanTidakBoleh } from "../../src/lib/laporan/repo";
import { revalidatePath } from "next/cache";
import { resetEnvCacheForTests } from "../../src/lib/env";
import type { LaporanStatus } from "../../src/lib/laporan/types";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const laporan = { update: vi.fn() };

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
  });
  resetEnvCacheForTests();
  laporan.update.mockReset().mockResolvedValue({ id: "lap_aaaaaaaa" });
  authMock.mockResolvedValue({ user: { email: "o@x.id" } });
  (createLaporanRepo as ReturnType<typeof vi.fn>).mockResolvedValue({ laporan, config: {} });
});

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
