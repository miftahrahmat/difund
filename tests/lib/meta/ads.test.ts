import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { MetaApiError } from "../../../src/lib/meta/graph";
import {
  fetchAdCreatives,
  fetchAdDaily,
  fetchAdPerf,
} from "../../../src/lib/meta/ads";
import fx from "../../fixtures/meta-ads.json";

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

const args = {
  adAccountId: "123",
  campaignIds: ["1", "2"],
  resultActionType: "purchase",
  since: "2026-12-01",
  until: "2026-12-07",
};

describe("fetchAdPerf", () => {
  it("memetakan baris level ad, mengikuti paging, dan memakai filter kampanye", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(fx.perf[0]))
      .mockResolvedValueOnce(json(fx.perf[1]));
    const rows = await fetchAdPerf(args, spy);
    expect(spy).toHaveBeenCalledTimes(2);
    const url = new URL(spy.mock.calls[0][0] as string);
    expect(url.pathname).toBe("/v23.0/act_123/insights");
    expect(url.searchParams.get("level")).toBe("ad");
    expect(url.searchParams.get("limit")).toBe("200");
    expect(url.searchParams.get("filtering")).toContain('"campaign.id"');
    const a1 = rows.find((r) => r.adId === "A1")!;
    expect(a1).toMatchObject({
      adName: "Video Ramadan",
      adsetName: "Set Umum",
      campaignName: "Kampanye Satu",
      spend: 250000,
      linkClicks: 180,
      result: 4,
      resultValue: 800000,
      plays3s: 500,
      thruplays: 120,
      qualityRanking: "ABOVE_AVERAGE",
    });
    const a2 = rows.find((r) => r.adId === "A2")!;
    expect(a2.plays3s).toBe(0);
    expect(a2.thruplays).toBe(0);
    expect(a2.qualityRanking).toBe("BELOW_AVERAGE_20");
  });

  it("tanpa kampanye tidak memanggil Meta", async () => {
    const spy = vi.fn<typeof fetch>();
    expect(await fetchAdPerf({ ...args, campaignIds: [] }, spy)).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("galat Meta dilempar sebagai MetaApiError", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockImplementation(async () =>
        json({ error: { message: "Token invalid", code: 190 } }, 400),
      );
    await expect(fetchAdPerf(args, spy)).rejects.toBeInstanceOf(MetaApiError);
  });
});

describe("fetchAdCreatives", () => {
  it("memecah 120 id menjadi 3 permintaan (50, 50, 20) dan menggabungkan hasil", async () => {
    const ids = Array.from({ length: 120 }, (_, i) => `AD${i}`);
    const spy = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const requested = new URL(input as string).searchParams
        .get("ids")!
        .split(",");
      return json(
        Object.fromEntries(requested.map((id) => [id, fx.creatives.A2])),
      );
    });
    const map = await fetchAdCreatives(ids, spy);
    expect(spy).toHaveBeenCalledTimes(3);
    const sizes = spy.mock.calls.map(
      (c) => new URL(c[0] as string).searchParams.get("ids")!.split(",").length,
    );
    expect(sizes).toEqual([50, 50, 20]);
    expect(map.size).toBe(120);
  });

  it("memetakan field creative; video_id kosong untuk iklan gambar", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => json(fx.creatives));
    const map = await fetchAdCreatives(["A1", "A2"], spy);
    const url = new URL(spy.mock.calls[0][0] as string);
    expect(url.pathname).toBe("/v23.0/");
    expect(url.searchParams.get("ids")).toBe("A1,A2");
    expect(url.searchParams.get("fields")).toBe(
      "effective_status,creative{thumbnail_url,image_url,body,title,call_to_action_type,video_id}",
    );
    expect(map.get("A1")).toMatchObject({
      adId: "A1",
      status: "ACTIVE",
      videoId: "V1",
      cta: "DONATE_NOW",
      thumbnailUrl: "https://cdn.example.org/a1-thumb.jpg",
      title: "Donasi Ramadan",
    });
    expect(map.get("A2")!.videoId).toBe("");
  });

  it("tanpa id tidak memanggil Meta", async () => {
    const spy = vi.fn<typeof fetch>();
    expect((await fetchAdCreatives([], spy)).size).toBe(0);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("fetchAdDaily", () => {
  it("memakai time_increment=1 dan filter ad.id", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(json(fx.daily[0]));
    const rows = await fetchAdDaily({ ...args, adIds: ["A1"] }, spy);
    const url = new URL(spy.mock.calls[0][0] as string);
    expect(url.searchParams.get("level")).toBe("ad");
    expect(url.searchParams.get("time_increment")).toBe("1");
    expect(url.searchParams.get("filtering")).toContain('"ad.id"');
    expect(rows).toEqual([
      {
        adId: "A1",
        date: "2026-12-01",
        spend: 50000,
        impressions: 2000,
        linkClicks: 30,
        frequency: 1.1,
        result: 1,
      },
    ]);
  });

  it("tanpa iklan tidak memanggil Meta", async () => {
    const spy = vi.fn<typeof fetch>();
    expect(await fetchAdDaily({ ...args, adIds: [] }, spy)).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });
});
