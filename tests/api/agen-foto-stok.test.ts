import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { kosongkanCachePixabay } from "../../src/lib/foto/pixabay";
import { GET } from "../../src/app/api/agen/foto-stok/route";
import { GET as AMBIL } from "../../src/app/api/berkas/web/route";

const TOKEN = "t".repeat(40);
const BESAR = "https://pixabay.com/get/g3f1a2b_1280.jpg";
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);

const jawabanPixabay = {
  hits: [
    {
      id: 195893, pageURL: "https://pixabay.com/photos/mosque-195893/", tags: "mosque, dawn, prayer",
      largeImageURL: BESAR, imageWidth: 4000, imageHeight: 6000, user: "Fotografer A",
    },
    {
      id: 1, pageURL: "https://pixabay.com/photos/x-1/", tags: "x",
      largeImageURL: "https://evil.example/get/x_1280.jpg", imageWidth: 10, imageHeight: 10, user: "B",
    },
  ],
};

const req = (qs: string, auth = true) =>
  new Request(`http://x/api/agen/foto-stok${qs}`, auth ? { headers: { Authorization: `Bearer ${TOKEN}` } } : {});

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
    PIXABAY_API_KEY: "kunci-pixabay",
  });
  delete process.env.DIFUND_URL;
  resetEnvCacheForTests();
  kosongkanCachePixabay();
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AGENT_TOKEN;
  delete process.env.PIXABAY_API_KEY;
  resetEnvCacheForTests();
});

describe("GET /api/agen/foto-stok", () => {
  it("tanpa token: ditolak tanpa memanggil Pixabay", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await GET(req("?q=masjid", false))).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it("mengembalikan foto Pixabay sebagai tautan bertanda Difund yang bisa diunduh", async () => {
    const f = vi.fn(async () => Response.json(jawabanPixabay));
    vi.stubGlobal("fetch", f);
    const res = await GET(req("?q=muslim%20man%20praying&orientasi=portrait"));
    expect(res.status).toBe(200);
    const body = await res.json();
    const u = new URL((f.mock.calls[0] as unknown as [string])[0]);
    expect(u.origin + u.pathname).toBe("https://pixabay.com/api/");
    expect(u.searchParams.get("q")).toBe("muslim man praying");
    expect(u.searchParams.get("orientation")).toBe("vertical");
    expect(u.searchParams.get("image_type")).toBe("photo");
    expect(u.searchParams.get("safesearch")).toBe("true");
    expect(u.searchParams.get("key")).toBe("kunci-pixabay");
    expect(body.foto).toHaveLength(1);
    expect(body.foto[0]).toMatchObject({
      nama: "pixabay-195893.jpg", alt: "mosque, dawn, prayer", fotografer: "Fotografer A",
      sumber: "https://pixabay.com/photos/mosque-195893/", lebar: 4000, tinggi: 6000,
    });
    expect(body.foto[0].src).toBeUndefined();
    expect(body.foto[0].url).toMatch(/^https:\/\/indit\.amalsholeh\.com\/api\/berkas\/web\?u=/);
    expect(body.lisensi).toContain("Pixabay");
    expect(JSON.stringify(body)).not.toContain("kunci-pixabay");

    const unduh = vi.fn(async () => new Response(JPG, { status: 200 }));
    vi.stubGlobal("fetch", unduh);
    const gambar = await AMBIL(new Request(body.foto[0].url));
    expect(gambar.status).toBe(200);
    expect(String((unduh.mock.calls[0] as unknown[])[0])).toBe(BESAR);
  });

  it("pencarian yang sama disimpan, tidak memanggil Pixabay lagi", async () => {
    const f = vi.fn(async () => Response.json(jawabanPixabay));
    vi.stubGlobal("fetch", f);
    await GET(req("?q=masjid"));
    await GET(req("?q=Masjid"));
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("q kosong atau orientasi salah: 400", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect((await GET(req("?q=a"))).status).toBe(400);
    expect((await GET(req("?q=masjid&orientasi=miring"))).status).toBe(400);
  });

  it("tanpa PIXABAY_API_KEY: 503", async () => {
    delete process.env.PIXABAY_API_KEY;
    resetEnvCacheForTests();
    const res = await GET(req("?q=masjid"));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("PIXABAY_API_KEY");
  });

  it("Pixabay menolak, habis kuota, atau tak terhubung: 502 tanpa membocorkan kunci", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 429 })));
    let res = await GET(req("?q=masjid"));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("Batas pencarian Pixabay habis, coba lagi sebentar lagi");
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("fetch failed https://pixabay.com/api/?key=kunci-pixabay");
    }));
    res = await GET(req("?q=langit"));
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain("kunci-pixabay");
  });
});
