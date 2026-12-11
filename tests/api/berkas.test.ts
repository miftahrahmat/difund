import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { BerkasTidakDitemukan, IzinDriveKurang } from "../../src/lib/drive/gateway";
import { buatTautanBerkas } from "../../src/lib/drive/tautan";

const unduh = vi.fn();
vi.mock("../../src/lib/drive/gateway", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/drive/gateway")>()),
  createGoogleDriveGateway: async () => ({ unduh }),
}));

import { GET } from "../../src/app/api/berkas/[fileId]/route";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const ctx = (id: string) => ({ params: Promise.resolve({ fileId: id }) });

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  delete process.env.DIFUND_URL;
  resetEnvCacheForTests();
  unduh.mockReset();
});

describe("GET /api/berkas/[fileId]", () => {
  it("tanda sah + PNG: 200", async () => {
    unduh.mockResolvedValue({ data: PNG, mimeType: "image/png", nama: "a.png" });
    const res = await GET(new Request(buatTautanBerkas("abc")), ctx("abc"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("private, max-age=300");
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG)).toBe(true);
  });
  it("tanda salah: 403", async () => {
    const res = await GET(new Request("http://x/api/berkas/abc?exp=1&sig=00"), ctx("abc"));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Tautan tidak sah atau sudah kedaluwarsa" });
    expect(unduh).not.toHaveBeenCalled();
  });
  it("PDF: 404", async () => {
    unduh.mockResolvedValue({ data: Buffer.from("%PDF"), mimeType: "application/pdf", nama: "a.pdf" });
    const res = await GET(new Request(buatTautanBerkas("abc")), ctx("abc"));
    expect(res.status).toBe(404);
  });
  it("Drive 404: 404", async () => {
    unduh.mockRejectedValue(new BerkasTidakDitemukan());
    const res = await GET(new Request(buatTautanBerkas("abc")), ctx("abc"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Berkas tidak ditemukan" });
  });
  it("izin Drive kurang: 503 tanpa petunjuk login", async () => {
    unduh.mockRejectedValue(new IzinDriveKurang());
    const res = await GET(new Request(buatTautanBerkas("abc")), ctx("abc"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Berkas sedang tidak bisa diambil" });
  });
  it("nosniff dan jenis dari byte; mimeType palsu: 404", async () => {
    unduh.mockResolvedValue({ data: PNG, mimeType: "image/jpeg", nama: "a" });
    const ok = await GET(new Request(buatTautanBerkas("abc")), ctx("abc"));
    expect(ok.headers.get("content-type")).toBe("image/png");
    expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
    unduh.mockResolvedValue({ data: Buffer.from("<!DOCTYPE html>"), mimeType: "image/png", nama: "a" });
    const bad = await GET(new Request(buatTautanBerkas("abc")), ctx("abc"));
    expect(bad.status).toBe(404);
  });
});
