import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth", () => ({ auth: vi.fn() }));
vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));
vi.mock("../../src/lib/analisis/pemicu", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/analisis/pemicu")>()),
  picuRutin: vi.fn(),
}));

import { kerjakanSekarang } from "../../src/app/(admin)/tugas/kerja-actions";
import { auth } from "../../src/auth";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";
import { picuRutin } from "../../src/lib/analisis/pemicu";
import { resetBatasUntukTes } from "../../src/lib/analisis/batas";
import { resetEnvCacheForTests } from "../../src/lib/env";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const picuMock = picuRutin as unknown as ReturnType<typeof vi.fn>;
const repo = {
  keputusan: { get: vi.fn() },
  tugas: { list: vi.fn() },
};

function tugas(o: Record<string, unknown> = {}) {
  return {
    id: "tgs_aaaaaaaa",
    keputusanId: "kpt_aaaaaaaa",
    indukId: "",
    jenis: "umum",
    peran: "strategi",
    status: "antre",
    judul: "Judul",
    isi: "Brief",
    diubah: "2026-12-11T00:00:00Z",
    ...o,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime("2026-12-11T03:00:00Z");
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
    KERJA_TRIGGER_ID: "trig_kerja1",
    KERJA_TRIGGER_TOKEN: "kunci-palsu",
  });
  resetEnvCacheForTests();
  resetBatasUntukTes();
  authMock.mockResolvedValue({ user: { email: "o@x.id" } });
  repo.keputusan.get.mockReset().mockImplementation(async (id: string) => ({ id, status: "dikonfirmasi" }));
  repo.tugas.list.mockReset().mockResolvedValue([tugas()]);
  picuMock.mockReset().mockResolvedValue({ ok: true, sesiUrl: "https://claude.ai/code/session_1" });
  (createKerjaRepo as ReturnType<typeof vi.fn>).mockResolvedValue(repo);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("kerjakanSekarang", () => {
  it("bukan pemilik → Belum login, repo tidak disentuh", async () => {
    authMock.mockResolvedValue(null);
    expect(await kerjakanSekarang("kpt_aaaaaaaa")).toEqual({ ok: false, error: "Belum login" });
    expect(createKerjaRepo).not.toHaveBeenCalled();
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("id bukan string, kosong, atau terlalu panjang → Keputusan tidak ditemukan", async () => {
    for (const v of [null, undefined, 5, {}, ["x"], "", "k".repeat(101)]) {
      expect(await kerjakanSekarang(v)).toEqual({ ok: false, error: "Keputusan tidak ditemukan" });
    }
    expect(createKerjaRepo).not.toHaveBeenCalled();
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("variabel pemicu kosong (id atau token) → pesan Coolify, repo tidak disentuh", async () => {
    for (const nama of ["KERJA_TRIGGER_ID", "KERJA_TRIGGER_TOKEN"]) {
      const asli = process.env[nama];
      process.env[nama] = "";
      resetEnvCacheForTests();
      expect(await kerjakanSekarang("kpt_aaaaaaaa")).toEqual({
        ok: false,
        error: "Tombol belum disiapkan: isi KERJA_TRIGGER_ID dan KERJA_TRIGGER_TOKEN di Coolify",
      });
      process.env[nama] = asli;
    }
    expect(createKerjaRepo).not.toHaveBeenCalled();
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("keputusan tidak ada", async () => {
    repo.keputusan.get.mockResolvedValue(null);
    expect(await kerjakanSekarang("kpt_zzzzzzzz")).toEqual({ ok: false, error: "Keputusan tidak ditemukan" });
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("usulan atau ditolak → belum dikonfirmasi", async () => {
    for (const status of ["usulan", "ditolak"]) {
      repo.keputusan.get.mockResolvedValue({ id: "kpt_aaaaaaaa", status });
      expect(await kerjakanSekarang("kpt_aaaaaaaa")).toEqual({ ok: false, error: "Keputusan belum dikonfirmasi" });
    }
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("tidak ada tugas siap → alasan dari alasanBelumSiap", async () => {
    repo.tugas.list.mockResolvedValue([
      tugas({ id: "tgs_induk001", status: "menunggu persetujuan" }),
    ]);
    expect(await kerjakanSekarang("kpt_aaaaaaaa")).toEqual({ ok: false, error: "Menunggu persetujuanmu" });
    expect(repo.tugas.list).toHaveBeenCalledWith({ keputusanId: "kpt_aaaaaaaa" });
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("berhasil → pemicu dipanggil sekali dengan payload persis dan tanpa token di hasil", async () => {
    const r = await kerjakanSekarang("kpt_aaaaaaaa");
    expect(picuMock).toHaveBeenCalledTimes(1);
    expect(picuMock).toHaveBeenCalledWith('{"keputusanId":"kpt_aaaaaaaa"}', {
      id: "trig_kerja1",
      token: "kunci-palsu",
      nama: { id: "KERJA_TRIGGER_ID", token: "KERJA_TRIGGER_TOKEN" },
    });
    expect(r).toEqual({ ok: true, sesiUrl: "https://claude.ai/code/session_1" });
    expect(JSON.stringify(r)).not.toContain("kunci-palsu");
  });
  it("klik ganda → ditahan 10 menit, keputusan lain tidak terkunci", async () => {
    expect((await kerjakanSekarang("kpt_aaaaaaaa")).ok).toBe(true);
    picuMock.mockClear();
    expect(await kerjakanSekarang("kpt_aaaaaaaa")).toEqual({
      ok: false,
      error: "Keputusan ini baru dijalankan. Tunggu 10 menit lagi",
    });
    expect(picuMock).not.toHaveBeenCalled();
    expect((await kerjakanSekarang("kpt_bbbbbbbb")).ok).toBe(true);
    vi.advanceTimersByTime(6 * 60_000);
    expect(await kerjakanSekarang("kpt_aaaaaaaa")).toEqual({
      ok: false,
      error: "Keputusan ini baru dijalankan. Tunggu 4 menit lagi",
    });
    vi.advanceTimersByTime(4 * 60_000);
    picuMock.mockClear();
    expect((await kerjakanSekarang("kpt_aaaaaaaa")).ok).toBe(true);
    expect(picuMock).toHaveBeenCalledTimes(1);
  });
  it("pemicu gagal → galat diteruskan dan tidak terkunci", async () => {
    picuMock.mockResolvedValueOnce({ ok: false, error: "X" });
    expect(await kerjakanSekarang("kpt_aaaaaaaa")).toEqual({ ok: false, error: "X" });
    expect((await kerjakanSekarang("kpt_aaaaaaaa")).ok).toBe(true);
  });
  it("repo melempar → ok:false dengan pesan aman tanpa melempar", async () => {
    repo.keputusan.get.mockRejectedValue(new Error("boom Bearer abcSECRET123"));
    const r = await kerjakanSekarang("kpt_aaaaaaaa");
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("SECRET123");
  });
  it("id dan kunci memakai id dari repo, bukan string mentah klien", async () => {
    repo.keputusan.get.mockResolvedValue({ id: "kpt_kanonik", status: "dikonfirmasi" });
    expect((await kerjakanSekarang("kpt_kanonik ")).ok).toBe(true);
    expect(picuMock.mock.calls[0]![0]).toBe('{"keputusanId":"kpt_kanonik"}');
    expect(repo.tugas.list).toHaveBeenCalledWith({ keputusanId: "kpt_kanonik" });
    picuMock.mockClear();
    expect(await kerjakanSekarang("kpt_kanonik")).toEqual({
      ok: false,
      error: "Keputusan ini baru dijalankan. Tunggu 10 menit lagi",
    });
    expect(picuMock).not.toHaveBeenCalled();
  });
  it("klik serentak → yang kedua ditolak selama pemicu berjalan, lalu kunci bersih", async () => {
    let selesai!: (v: { ok: true; sesiUrl: string | null }) => void;
    picuMock.mockReturnValueOnce(new Promise((res) => (selesai = res)));
    const pertama = kerjakanSekarang("kpt_aaaaaaaa");
    await vi.waitFor(() => expect(picuMock).toHaveBeenCalledTimes(1));
    expect(await kerjakanSekarang("kpt_aaaaaaaa")).toEqual({
      ok: false,
      error: "Keputusan ini sedang dijalankan. Tunggu sebentar",
    });
    expect(picuMock).toHaveBeenCalledTimes(1);
    expect((await kerjakanSekarang("kpt_bbbbbbbb")).ok).toBe(true);
    selesai({ ok: true, sesiUrl: null });
    expect(await pertama).toEqual({ ok: true, sesiUrl: null });
    vi.advanceTimersByTime(10 * 60_000);
    picuMock.mockClear();
    expect((await kerjakanSekarang("kpt_aaaaaaaa")).ok).toBe(true);
    expect(picuMock).toHaveBeenCalledTimes(1);
  });
});
