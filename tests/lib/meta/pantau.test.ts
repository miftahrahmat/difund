import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { MetaApiError } from "../../../src/lib/meta/graph";
import { fetchAngkaIklan, fetchStrukturIklan } from "../../../src/lib/meta/pantau";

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

const baris = {
  ad_id: "701",
  adset_id: "801",
  campaign_id: "1",
  spend: "150000",
  impressions: "10000",
  inline_link_clicks: "120",
  frequency: "1.8",
  quality_ranking: "ABOVE_AVERAGE",
  actions: [
    { action_type: "purchase", value: "3" },
    { action_type: "link_click", value: "120" },
  ],
};

describe("fetchAngkaIklan", () => {
  const args = { adAccountId: "123", campaignIds: ["1", "2"], resultActionType: "purchase" };

  it("satu panggilan insights level ad untuk semua kampanye, mengikuti paging", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ data: [baris], paging: { next: "https://graph.facebook.com/v23.0/next" } }))
      .mockResolvedValueOnce(json({ data: [{ ...baris, ad_id: "702", actions: undefined, quality_ranking: undefined }] }));
    const rows = await fetchAngkaIklan({ ...args, periode: { since: "2026-12-06", until: "2026-12-12" } }, spy);
    expect(spy).toHaveBeenCalledTimes(2);
    const url = new URL(spy.mock.calls[0][0] as string);
    expect(url.pathname).toBe("/v23.0/act_123/insights");
    expect(url.searchParams.get("level")).toBe("ad");
    expect(JSON.parse(url.searchParams.get("filtering") ?? "")).toEqual([
      { field: "campaign.id", operator: "IN", value: ["1", "2"] },
    ]);
    expect(JSON.parse(url.searchParams.get("time_range") ?? "")).toEqual({ since: "2026-12-06", until: "2026-12-12" });
    expect(url.searchParams.get("date_preset")).toBeNull();
    expect(rows).toEqual([
      {
        adId: "701", adsetId: "801", campaignId: "1", belanja: 150000, hasil: 3, impressions: 10000, linkClicks: 120,
        frekuensi: 1.8, kualitas: "ABOVE_AVERAGE",
      },
      {
        adId: "702", adsetId: "801", campaignId: "1", belanja: 150000, hasil: 0, impressions: 10000, linkClicks: 120,
        frekuensi: 1.8, kualitas: "",
      },
    ]);
  });

  it("periode maksimum memakai date_preset=maximum tanpa time_range", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ data: [] }));
    await fetchAngkaIklan({ ...args, periode: "maksimum" }, spy);
    const url = new URL(spy.mock.calls[0][0] as string);
    expect(url.searchParams.get("date_preset")).toBe("maximum");
    expect(url.searchParams.get("time_range")).toBeNull();
  });

  it("tanpa kampanye: tidak memanggil Meta", async () => {
    const spy = vi.fn<typeof fetch>();
    expect(await fetchAngkaIklan({ ...args, campaignIds: [], periode: "maksimum" }, spy)).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("galat Meta dilempar sebagai MetaApiError", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(json({ error: { message: "Invalid", code: 100 } }, 400));
    await expect(fetchAngkaIklan({ ...args, periode: "maksimum" }, spy)).rejects.toBeInstanceOf(MetaApiError);
  });
});

describe("fetchStrukturIklan", () => {
  it("satu panggilan ?ids= dengan ad set dan iklan bersarang; anggaran dalam satuan Graph", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValueOnce(
      json({
        "1": {
          id: "1", name: "K1", effective_status: "ACTIVE", created_time: "2026-12-01T10:00:00+0700", daily_budget: "300000",
          adsets: {
            data: [{ id: "801", name: "AS1", effective_status: "ACTIVE", created_time: "2026-12-01T10:01:00+0700" }],
          },
          ads: {
            data: [
              { id: "701", name: "Iklan A", effective_status: "ACTIVE", created_time: "2026-12-01T10:02:00+0700", adset_id: "801" },
              { id: "702", name: "Iklan B", effective_status: "PAUSED", created_time: "2026-12-02T10:02:00+0700", adset_id: "801" },
            ],
          },
        },
        "2": {
          id: "2", name: "K2", effective_status: "PAUSED", created_time: "2026-11-01T10:00:00+0700", daily_budget: "0",
          adsets: { data: [{ id: "802", name: "AS2", effective_status: "PAUSED", created_time: "x", daily_budget: "50000" }] },
        },
      }),
    );
    const out = await fetchStrukturIklan(["1", "2", "3"], spy);
    expect(spy).toHaveBeenCalledTimes(1);
    const url = new URL(spy.mock.calls[0][0] as string);
    expect(url.pathname).toBe("/v23.0/");
    expect(url.searchParams.get("ids")).toBe("1,2,3");
    expect(url.searchParams.get("fields")).toContain("adsets");
    expect(url.searchParams.get("fields")).toContain("ads");
    expect(out).toEqual([
      {
        id: "1", nama: "K1", status: "ACTIVE", dibuat: "2026-12-01T10:00:00+0700", anggaranHarianMeta: 300000,
        adset: [
          {
            id: "801", nama: "AS1", status: "ACTIVE", dibuat: "2026-12-01T10:01:00+0700", anggaranHarianMeta: null,
            iklan: [
              { id: "701", nama: "Iklan A", status: "ACTIVE", dibuat: "2026-12-01T10:02:00+0700" },
              { id: "702", nama: "Iklan B", status: "PAUSED", dibuat: "2026-12-02T10:02:00+0700" },
            ],
          },
        ],
      },
      {
        id: "2", nama: "K2", status: "PAUSED", dibuat: "2026-11-01T10:00:00+0700", anggaranHarianMeta: null,
        adset: [{ id: "802", nama: "AS2", status: "PAUSED", dibuat: "x", anggaranHarianMeta: 50000, iklan: [] }],
      },
    ]);
  });

  it("mengikuti halaman berikutnya dari edge bersarang", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json({
          "1": {
            id: "1", name: "K1", effective_status: "ACTIVE", created_time: "t",
            adsets: { data: [{ id: "801", name: "AS1", effective_status: "ACTIVE", created_time: "t" }] },
            ads: {
              data: [{ id: "701", name: "A", effective_status: "ACTIVE", created_time: "t", adset_id: "801" }],
              paging: { next: "https://graph.facebook.com/v23.0/1/ads?after=x" },
            },
          },
        }),
      )
      .mockResolvedValueOnce(json({ data: [{ id: "702", name: "B", effective_status: "ACTIVE", created_time: "t", adset_id: "801" }] }));
    const out = await fetchStrukturIklan(["1"], spy);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(out[0].adset[0].iklan.map((i) => i.id)).toEqual(["701", "702"]);
  });

  it("menolak halaman berikutnya di luar graph.facebook.com", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValueOnce(
      json({
        "1": {
          id: "1", name: "K1", effective_status: "ACTIVE", created_time: "t",
          ads: { data: [], paging: { next: "https://evil.example/ads" } },
        },
      }),
    );
    await expect(fetchStrukturIklan(["1"], spy)).rejects.toBeInstanceOf(MetaApiError);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("tanpa kampanye: tidak memanggil Meta", async () => {
    const spy = vi.fn<typeof fetch>();
    expect(await fetchStrukturIklan([], spy)).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });
});
