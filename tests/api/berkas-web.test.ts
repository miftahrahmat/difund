import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { buatTautanFotoWeb } from "../../src/lib/drive/tautan";
import { GET } from "../../src/app/api/berkas/web/route";

const SRC = "https://amalsholeh-s3.imgix.net/content/Abc.jpg";
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  delete process.env.DIFUND_URL;
  resetEnvCacheForTests();
});
afterEach(() => vi.unstubAllGlobals());

describe("GET /api/berkas/web", () => {
  it("tanda sah: mengambil foto dari CDN dan mengembalikan JPEG", async () => {
    const f = vi.fn(async () => new Response(JPG, { status: 200 }));
    vi.stubGlobal("fetch", f);
    const res = await GET(new Request(buatTautanFotoWeb(SRC)));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPG);
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe(`${SRC}?w=1600&q=85&fm=jpg`);
  });
  it("tanda salah atau alamat lain: 403 tanpa fetch", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const sah = new URL(buatTautanFotoWeb(SRC));
    sah.searchParams.set("u", "https://evil.example/content/Abc.jpg");
    expect((await GET(new Request(sah))).status).toBe(403);
    expect((await GET(new Request(`http://x/api/berkas/web?u=${encodeURIComponent(SRC)}&exp=1&sig=00`))).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
  it("bukan gambar atau CDN gagal: 502", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 200 })));
    expect((await GET(new Request(buatTautanFotoWeb(SRC)))).status).toBe(502);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 500 })));
    expect((await GET(new Request(buatTautanFotoWeb(SRC)))).status).toBe(502);
  });
});
