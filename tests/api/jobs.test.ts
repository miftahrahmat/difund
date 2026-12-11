import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/pull/deps", () => ({ createPullDeps: vi.fn(async () => ({ fake: true })) }));
vi.mock("../../src/lib/pull/runPull", () => ({ runPull: vi.fn() }));

import { POST } from "../../src/app/api/jobs/harian/route";
import { createPullDeps } from "../../src/lib/pull/deps";
import { runPull } from "../../src/lib/pull/runPull";
import { GoogleNotConnectedError } from "../../src/lib/google/client";
import { resetEnvCacheForTests } from "../../src/lib/env";

const SECRET = "rahasia-cron-123";
const req = (authz?: string) =>
  new Request("http://x/api/jobs/harian", {
    method: "POST",
    headers: authz ? { authorization: authz } : {},
  });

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
    CRON_SECRET: SECRET,
  });
  resetEnvCacheForTests();
  vi.mocked(runPull).mockResolvedValue([
    { programId: "A", status: "berhasil", pesan: "ok", rowsWritten: 1 },
  ]);
});

describe("POST /api/jobs/harian", () => {
  it("401 tanpa header", async () => {
    expect((await POST(req())).status).toBe(401);
    expect(createPullDeps).not.toHaveBeenCalled();
  });
  it("401 secret salah (panjang sama dan beda)", async () => {
    expect((await POST(req("Bearer salah"))).status).toBe(401);
    expect((await POST(req(`Bearer ${"x".repeat(SECRET.length)}`))).status).toBe(401);
    expect(createPullDeps).not.toHaveBeenCalled();
  });
  it("200 dengan secret benar", async () => {
    const res = await POST(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect((await res.json()).results).toHaveLength(1);
    expect(runPull).toHaveBeenCalledWith({ mode: "terjadwal" }, { fake: true });
  });
  it("409 bila Google belum tersambung", async () => {
    vi.mocked(createPullDeps).mockRejectedValueOnce(new GoogleNotConnectedError());
    const res = await POST(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(
      "Akun Google belum tersambung. Login ulang di dashboard.",
    );
  });
  it("409 bila token Google kedaluwarsa saat job berjalan (invalid_grant)", async () => {
    vi.mocked(runPull).mockRejectedValueOnce(new GoogleNotConnectedError("kedaluwarsa"));
    const res = await POST(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(409);
  });
  it("500 bila satu-satunya hasil adalah kegagalan membaca konfigurasi ('-')", async () => {
    vi.mocked(runPull).mockResolvedValueOnce([
      { programId: "-", status: "gagal", pesan: "Tab Program tidak ditemukan", rowsWritten: 0 },
    ]);
    const res = await POST(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBe("Terjadi kesalahan: Tab Program tidak ditemukan");
    expect(json.results).toHaveLength(1);
  });
  it("200 bila hasil '-' hanya 'dilewati' (tidak ada program aktif)", async () => {
    vi.mocked(runPull).mockResolvedValueOnce([
      { programId: "-", status: "dilewati", pesan: "Tidak ada program aktif", rowsWritten: 0 },
    ]);
    expect((await POST(req(`Bearer ${SECRET}`))).status).toBe(200);
  });
  it("500 tanpa stack untuk error lain", async () => {
    vi.mocked(runPull).mockRejectedValueOnce(new Error("meledak"));
    const res = await POST(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Terjadi kesalahan: meledak" });
  });
});
