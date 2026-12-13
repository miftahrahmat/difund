import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { GET } from "../../src/app/api/agen/foto-stok/route";
import { GET as AMBIL } from "../../src/app/api/berkas/web/route";

const TOKEN = "t".repeat(40);
const ASLI = "https://images.pexels.com/photos/2880507/pexels-photo-2880507.jpeg";
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);

const jawabanPexels = {
  photos: [
    {
      id: 2880507, width: 4000, height: 6000, url: "https://www.pexels.com/photo/2880507/",
      photographer: "Fotografer A", alt: "Pria berdoa di masjid", src: { original: ASLI },
    },
    {
      id: 1, width: 10, height: 10, url: "https://www.pexels.com/photo/1/",
      photographer: "B", alt: null, src: { original: "https://evil.example/photos/1/x.jpeg" },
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
    PEXELS_API_KEY: "kunci-pexels",
  });
  delete process.env.DIFUND_URL;
  resetEnvCacheForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AGENT_TOKEN;
  delete process.env.PEXELS_API_KEY;
  resetEnvCacheForTests();
});

describe("GET /api/agen/foto-stok", () => {
  it("tanpa token: ditolak tanpa memanggil Pexels", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await GET(req("?q=masjid", false))).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it("mengembalikan foto Pexels sebagai tautan bertanda Difund yang bisa diunduh", async () => {
    const f = vi.fn(async () => Response.json(jawabanPexels));
    vi.stubGlobal("fetch", f);
    const res = await GET(req("?q=muslim%20man%20praying&orientasi=portrait"));
    expect(res.status).toBe(200);
    const body = await res.json();
    const panggil = f.mock.calls[0] as unknown as [string, RequestInit];
    const u = new URL(panggil[0]);
    expect(u.origin + u.pathname).toBe("https://api.pexels.com/v1/search");
    expect(u.searchParams.get("query")).toBe("muslim man praying");
    expect(u.searchParams.get("orientation")).toBe("portrait");
    expect((panggil[1].headers as Record<string, string>).Authorization).toBe("kunci-pexels");
    expect(body.foto).toHaveLength(1);
    expect(body.foto[0]).toMatchObject({
      nama: "pexels-2880507.jpg", alt: "Pria berdoa di masjid", fotografer: "Fotografer A",
      sumber: "https://www.pexels.com/photo/2880507/", lebar: 4000, tinggi: 6000,
    });
    expect(body.foto[0].src).toBeUndefined();
    expect(body.foto[0].url).toMatch(/^https:\/\/indit\.amalsholeh\.com\/api\/berkas\/web\?u=/);
    expect(body.lisensi).toContain("Lisensi Pexels");
    expect(JSON.stringify(body)).not.toContain("kunci-pexels");

    const unduh = vi.fn(async () => new Response(JPG, { status: 200 }));
    vi.stubGlobal("fetch", unduh);
    const gambar = await AMBIL(new Request(body.foto[0].url));
    expect(gambar.status).toBe(200);
    expect(String((unduh.mock.calls[0] as unknown[])[0])).toBe(`${ASLI}?auto=compress&cs=tinysrgb&w=1600`);
  });

  it("q kosong atau orientasi salah: 400", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect((await GET(req("?q=a"))).status).toBe(400);
    expect((await GET(req("?q=masjid&orientasi=miring"))).status).toBe(400);
  });

  it("tanpa PEXELS_API_KEY: 503", async () => {
    delete process.env.PEXELS_API_KEY;
    resetEnvCacheForTests();
    const res = await GET(req("?q=masjid"));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("PEXELS_API_KEY");
  });

  it("Pexels menolak atau habis kuota: 502 dengan pesan jelas", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 429 })));
    const res = await GET(req("?q=masjid"));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("Batas pencarian Pexels habis, coba lagi nanti");
  });
});
