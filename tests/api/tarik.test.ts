import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth", () => ({ auth: vi.fn() }));
vi.mock("../../src/lib/pull/deps", () => ({ createPullDeps: vi.fn(async () => ({ fake: true })) }));
vi.mock("../../src/lib/pull/runPull", () => ({ runPull: vi.fn(), previewPull: vi.fn() }));

import { POST as TARIK } from "../../src/app/api/tarik/route";
import { POST as PRATINJAU } from "../../src/app/api/tarik/pratinjau/route";
import { auth } from "../../src/auth";
import { createPullDeps } from "../../src/lib/pull/deps";
import { previewPull, runPull } from "../../src/lib/pull/runPull";
import { GoogleNotConnectedError } from "../../src/lib/google/client";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { yesterdayJakarta } from "../../src/lib/dates";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const body = (b: unknown, raw = false) =>
  new Request("http://x/api/tarik", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ? (b as string) : JSON.stringify(b),
  });
const valid = { programIds: ["A"], since: "2026-12-01", until: "2026-12-05" };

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
  authMock.mockResolvedValue({ user: { email: "o@x.id" } });
  vi.mocked(runPull).mockResolvedValue([
    { programId: "A", status: "berhasil", pesan: "ok", rowsWritten: 5 },
  ]);
  vi.mocked(previewPull).mockResolvedValue([{ programId: "A", changedCells: 3 }]);
});

describe.each([
  ["tarik", TARIK],
  ["pratinjau", PRATINJAU],
])("POST /api/tarik (%s) validasi dan sesi", (_n, handler) => {
  it("401 tanpa sesi", async () => {
    authMock.mockResolvedValue(null);
    const res = await handler(body(valid));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Belum login" });
  });
  it("401 untuk email bukan pemilik", async () => {
    authMock.mockResolvedValue({ user: { email: "lain@x.id" } });
    expect((await handler(body(valid))).status).toBe(401);
    expect(createPullDeps).not.toHaveBeenCalled();
  });
  it("400 since > until", async () => {
    const res = await handler(body({ ...valid, since: "2026-12-05", until: "2026-12-01" }));
    expect(res.status).toBe(400);
    expect(typeof (await res.json()).error).toBe("string");
  });
  it("400 rentang > 93 hari", async () => {
    expect((await handler(body({ ...valid, since: "2026-01-01", until: "2026-06-01" }))).status).toBe(400);
  });
  it("400 tanggal tidak nyata / format salah", async () => {
    expect((await handler(body({ ...valid, since: "2026-02-31" }))).status).toBe(400);
    expect((await handler(body({ ...valid, until: "5/12/2026" }))).status).toBe(400);
  });
  it("400 programIds kosong atau berisi string kosong", async () => {
    expect((await handler(body({ ...valid, programIds: [] }))).status).toBe(400);
    expect((await handler(body({ ...valid, programIds: [""] }))).status).toBe(400);
  });
  it("400 until setelah kemarin", async () => {
    const res = await handler(body({ ...valid, since: "2026-12-01", until: "2099-01-01" }));
    expect(res.status).toBe(400);
    const y = yesterdayJakarta();
    const ok = await handler(body({ ...valid, since: y, until: y }));
    expect(ok.status).toBe(200);
  });
  it("400 untuk JSON rusak", async () => {
    expect((await handler(body("{bukan json", true))).status).toBe(400);
  });
  it("409 bila Google belum tersambung", async () => {
    vi.mocked(createPullDeps).mockRejectedValueOnce(new GoogleNotConnectedError());
    const res = await handler(body(valid));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(
      "Akun Google belum tersambung. Login ulang di dashboard.",
    );
  });
  it("500 tanpa stack untuk error lain", async () => {
    vi.mocked(createPullDeps).mockRejectedValueOnce(new Error("boom"));
    const res = await handler(body(valid));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Terjadi kesalahan: boom" });
  });
});

describe("hasil sukses", () => {
  it("/api/tarik 200 {results}", async () => {
    const res = await TARIK(body(valid));
    expect(res.status).toBe(200);
    expect((await res.json()).results[0].programId).toBe("A");
    expect(runPull).toHaveBeenCalledWith({ mode: "manual", ...valid }, { fake: true });
  });
  it("/api/tarik/pratinjau 200 {preview}", async () => {
    const res = await PRATINJAU(body(valid));
    expect(res.status).toBe(200);
    expect((await res.json()).preview).toEqual([{ programId: "A", changedCells: 3 }]);
  });
});
