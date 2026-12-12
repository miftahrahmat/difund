import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";

const TOKEN = "TOKEN-RAHASIA-123";
const saved = { ...process.env };

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@example.org",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: "sheet",
    META_ACCESS_TOKEN: TOKEN,
    METABASE_URL: "https://mb.example.org",
    METABASE_API_KEY: "k",
    CRON_SECRET: "c",
  });
  delete process.env.META_API_VERSION;
  resetEnvCacheForTests();
});

afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

import { MetaApiError, postForm } from "../../../src/lib/meta/graph";
import {
  buatCreative,
  buatIklanPaused,
  pratinjau,
  ubahAnggaranHarian,
  ubahStatus,
  unggahGambar,
} from "../../../src/lib/meta/tulis";

function fake(res: Response | (() => Response)) {
  return vi.fn<typeof fetch>(async () =>
    typeof res === "function" ? res() : res,
  );
}
function body(spy: ReturnType<typeof fake>): URLSearchParams {
  const init = spy.mock.calls[0][1] as RequestInit;
  return new URLSearchParams(String(init.body));
}

describe("postForm", () => {
  it("POST form-urlencoded dengan Bearer, tanpa access_token", async () => {
    const spy = fake(json({ id: "1" }));
    const out = await postForm("act_1/ads", { name: "x" }, spy as unknown as typeof fetch);
    expect(out).toEqual({ id: "1" });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/^https:\/\/graph\.facebook\.com\/v[\d.]+\/act_1\/ads$/);
    expect(init.method).toBe("POST");
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(h["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(String(init.body)).not.toContain("access_token");
    expect(url).not.toContain("access_token");
  });
  it("tidak mengulang pada 500", async () => {
    const spy = fake(() => new Response("boom", { status: 500 }));
    await expect(
      postForm("x", {}, spy as unknown as typeof fetch),
    ).rejects.toBeInstanceOf(MetaApiError);
    expect(spy).toHaveBeenCalledTimes(1);
  });
  it("galat Meta", async () => {
    const spy = fake(json({ error: { message: "Invalid parameter", code: 100 } }, 400));
    await expect(
      postForm("x", {}, spy as unknown as typeof fetch),
    ).rejects.toThrow("Meta API: Invalid parameter");
  });
});

describe("unggahGambar", () => {
  it("mengirim bytes base64 dan mengembalikan hash", async () => {
    const spy = fake(json({ images: { bytes: { hash: "abc" } } }));
    const h = await unggahGambar("123", Buffer.from("hello"), spy as unknown as typeof fetch);
    expect(h).toBe("abc");
    expect((spy.mock.calls[0][0] as string)).toContain("/act_123/adimages");
    expect(body(spy).get("bytes")).toBe(Buffer.from("hello").toString("base64"));
  });
  it("tanpa hash melempar", async () => {
    const spy = fake(json({ images: { bytes: {} } }));
    await expect(
      unggahGambar("123", Buffer.from("x"), spy as unknown as typeof fetch),
    ).rejects.toThrow("Meta API: hash gambar tidak ada di respons");
  });
});

describe("buat creative, iklan, status, anggaran", () => {
  it("buatCreative mengembalikan id", async () => {
    const spy = fake(json({ id: "C1" }));
    expect(await buatCreative("123", { name: "n" }, spy as unknown as typeof fetch)).toBe("C1");
    expect((spy.mock.calls[0][0] as string)).toContain("/act_123/adcreatives");
  });
  it("buatIklanPaused", async () => {
    const spy = fake(json({ id: "AD1" }));
    const id = await buatIklanPaused(
      "123",
      { nama: "Iklan", adsetId: "S1", creativeId: "C1" },
      spy as unknown as typeof fetch,
    );
    expect(id).toBe("AD1");
    const b = body(spy);
    expect(b.get("status")).toBe("PAUSED");
    expect(b.get("adset_id")).toBe("S1");
    expect(b.get("name")).toBe("Iklan");
    expect(b.get("creative")).toBe('{"creative_id":"C1"}');
  });
  it("ubahStatus dan ubahAnggaranHarian", async () => {
    const spy = fake(json({ success: true }));
    await ubahStatus("AD1", "ACTIVE", spy as unknown as typeof fetch);
    expect((spy.mock.calls[0][0] as string)).toContain("/AD1");
    expect(body(spy).get("status")).toBe("ACTIVE");
    const spy2 = fake(json({ success: true }));
    await ubahAnggaranHarian("S1", 75000, spy2 as unknown as typeof fetch);
    expect(body(spy2).get("daily_budget")).toBe("75000");
  });
});

describe("pratinjau", () => {
  it("mengurai src iframe dan mendekode &amp;", async () => {
    const spy = fake(
      json({
        data: [
          {
            body: '<iframe src="https://www.facebook.com/ads/api/preview_iframe.php?d=1&amp;t=2" width="320"></iframe>',
          },
        ],
      }),
    );
    const src = await pratinjau("C1", "MOBILE_FEED_STANDARD", spy as unknown as typeof fetch);
    expect(src).toBe("https://www.facebook.com/ads/api/preview_iframe.php?d=1&t=2");
    expect(spy.mock.calls[0][0] as string).toContain("C1/previews?ad_format=MOBILE_FEED_STANDARD");
  });
  it("subdomain facebook.com lain (business) diterima", async () => {
    const spy = fake(json({ data: [{ body: '<iframe src="https://business.facebook.com/ads/api/preview_iframe.php?d=1"></iframe>' }] }));
    await expect(pratinjau("C1", "INSTAGRAM_STORY", spy as unknown as typeof fetch)).resolves.toBe(
      "https://business.facebook.com/ads/api/preview_iframe.php?d=1",
    );
  });
  it("host mirip facebook ditolak dan disebut di pesan", async () => {
    const spy = fake(json({ data: [{ body: '<iframe src="https://evilfacebook.com/x"></iframe>' }] }));
    await expect(pratinjau("C1", "INSTAGRAM_STORY", spy as unknown as typeof fetch)).rejects.toThrow(
      "Meta API: alamat pratinjau tidak dipercaya (evilfacebook.com)",
    );
  });
  it("host lain ditolak", async () => {
    const spy = fake(json({ data: [{ body: '<iframe src="https://evil.example.com/x"></iframe>' }] }));
    await expect(
      pratinjau("C1", "INSTAGRAM_STORY", spy as unknown as typeof fetch),
    ).rejects.toThrow("Meta API: alamat pratinjau tidak dipercaya");
  });
  it("data-src tidak dianggap src", async () => {
    const spy = fake(
      json({
        data: [
          {
            body: '<iframe data-src="https://www.facebook.com/decoy" src="https://evil.example.com/x"></iframe>',
          },
        ],
      }),
    );
    await expect(
      pratinjau("C1", "INSTAGRAM_STORY", spy as unknown as typeof fetch),
    ).rejects.toThrow("Meta API: alamat pratinjau tidak dipercaya");
  });
  it("data kosong melempar", async () => {
    const spy = fake(json({ data: [] }));
    await expect(
      pratinjau("C1", "INSTAGRAM_STORY", spy as unknown as typeof fetch),
    ).rejects.toThrow("Meta API: pratinjau tidak tersedia");
  });
});

describe("batas waktu dan subkode galat", () => {
  it("postForm dan getJson membawa AbortSignal (batas waktu)", async () => {
    const { getJson } = await import("../../../src/lib/meta/graph");
    const spy = fake(json({ id: "1" }));
    await postForm("act_1/ads", { a: "b" }, spy);
    expect((spy.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
    const spy2 = fake(json({ ok: true }));
    await getJson("https://graph.facebook.com/v1/x", spy2);
    expect((spy2.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });

  it("MetaApiError membawa code dan subcode dari galat Meta", async () => {
    const spy = fake(json({ error: { message: "Object does not exist", code: 100, error_subcode: 33 } }, 400));
    await expect(postForm("1", { status: "ARCHIVED" }, spy)).rejects.toMatchObject({ code: 100, subcode: 33 });
    const spy2 = fake(json({ error: { message: "x", code: 100 } }, 400));
    await expect(postForm("1", { status: "ARCHIVED" }, spy2)).rejects.toMatchObject({ code: 100, subcode: undefined });
  });
});
