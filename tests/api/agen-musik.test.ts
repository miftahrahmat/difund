import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as daftar } from "../../src/app/api/agen/aset/musik/route";
import { GET as berkas } from "../../src/app/api/agen/aset/musik/[id]/route";
import { resetEnvCacheForTests } from "../../src/lib/env";

const TOKEN = "t".repeat(40);
const req = (url: string, t: string | null = TOKEN) =>
  new Request(url, { headers: t ? { authorization: `Bearer ${t}` } : {} });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
    DIFUND_URL: "http://difund.test",
  });
  resetEnvCacheForTests();
});
afterEach(() => {
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("GET /api/agen/aset/musik", () => {
  it("menolak tanpa token", async () => {
    expect((await daftar(req("http://x/api/agen/aset/musik", null))).status).toBe(401);
    expect((await berkas(req("http://x/a", null), params("mixkit-614"))).status).toBe(401);
  });

  it("mendaftar trek tanpa nama berkas", async () => {
    const res = await daftar(req("http://x/api/agen/aset/musik"));
    expect(res.status).toBe(200);
    const { musik } = await res.json();
    const trek = musik.find((m: { id: string }) => m.id === "mixkit-614");
    expect(trek.harapanMulai).toBe(71.2);
    expect(trek).not.toHaveProperty("berkas");
  });
});

describe("GET /api/agen/aset/musik/[id]", () => {
  it("menyajikan MP3 utuh dengan Content-Length", async () => {
    const res = await berkas(req("http://x/a"), params("mixkit-614"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    const isi = new Uint8Array(await res.arrayBuffer());
    expect(Number(res.headers.get("content-length"))).toBe(isi.length);
    const id3 = String.fromCharCode(isi[0], isi[1], isi[2]) === "ID3";
    expect(id3 || (isi[0] === 0xff && (isi[1] & 0xf0) === 0xf0)).toBe(true);
  });

  it("404 untuk id tak dikenal dan upaya keluar folder", async () => {
    expect((await berkas(req("http://x/a"), params("nope"))).status).toBe(404);
    expect((await berkas(req("http://x/a"), params("../package.json"))).status).toBe(404);
  });
});
