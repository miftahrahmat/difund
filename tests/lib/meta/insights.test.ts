import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import {
  MetaApiError,
  fetchAccountTimezone,
  fetchActiveCampaignIds,
  fetchDailyMeta,
  fetchReach,
} from "../../../src/lib/meta/insights";
import fixture from "../../fixtures/meta-insights.json";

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
  until: "2026-12-02",
};

function pagedFetch() {
  return vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(json(fixture.pages[0]))
    .mockResolvedValueOnce(json(fixture.pages[1]));
}

describe("fetchDailyMeta", () => {
  it("memetakan baris, mengikuti paging, dan mengirim header Authorization", async () => {
    const spy = pagedFetch();
    const rows = await fetchDailyMeta(args, spy);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      date: "2026-12-01",
      reach: 1200,
      impressions: 3400,
      linkClicks: 85,
      result: 3,
      resultValue: 450000,
      spend: 125000.5,
    });
    expect(rows[1]).toEqual({
      date: "2026-12-02",
      reach: 900,
      impressions: 2100,
      linkClicks: 40,
      result: 0,
      resultValue: 0,
      spend: 80000,
    });
    expect(spy).toHaveBeenCalledTimes(2);
    const [url1, init1] = spy.mock.calls[0];
    const u = new URL(String(url1));
    expect(u.origin + u.pathname).toBe("https://graph.facebook.com/v23.0/act_123/insights");
    expect(u.searchParams.get("level")).toBe("account");
    expect(u.searchParams.get("time_increment")).toBe("1");
    expect(u.searchParams.get("limit")).toBe("100");
    expect(u.searchParams.get("fields")).toBe(
      "reach,impressions,inline_link_clicks,spend,actions,action_values",
    );
    expect(JSON.parse(u.searchParams.get("time_range")!)).toEqual({
      since: "2026-12-01",
      until: "2026-12-02",
    });
    expect(JSON.parse(u.searchParams.get("filtering")!)).toEqual([
      { field: "campaign.id", operator: "IN", value: ["1", "2"] },
    ]);
    expect(new Headers(init1?.headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(String(spy.mock.calls[1][0])).toContain("after=CURSOR2");
    expect(new Headers(spy.mock.calls[1][1]?.headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("tidak ada token di URL", async () => {
    const spy = pagedFetch();
    await fetchDailyMeta(args, spy);
    for (const c of spy.mock.calls) expect(String(c[0])).not.toContain(TOKEN);
  });

  it("nilai tidak valid menjadi 0, bukan NaN", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(
      json({
        data: [{ date_start: "2026-12-03", reach: "abc", actions: [{ action_type: "purchase", value: "x" }] }],
      }),
    );
    const rows = await fetchDailyMeta(args, spy);
    expect(rows[0]).toEqual({
      date: "2026-12-03",
      reach: 0,
      impressions: 0,
      linkClicks: 0,
      result: 0,
      resultValue: 0,
      spend: 0,
    });
  });

  it("melempar MetaApiError dengan code, tanpa token di pesan", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ error: { message: "Invalid OAuth access token", code: 190 } }, 400));
    const err = await fetchDailyMeta(args, spy).catch((e) => e);
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err.code).toBe(190);
    expect(err.message).toContain("Invalid OAuth access token");
    expect(err.message).not.toContain(TOKEN);
  });

  it("respons bukan JSON → MetaApiError dengan status HTTP", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(new Response("<html>", { status: 502 }));
    const err = await fetchDailyMeta(args, spy).catch((e) => e);
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err.message).toContain("502");
  });

  it("membuang baris tanpa date_start", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ data: [{ reach: "5" }, { date_start: "2026-12-01", reach: "7" }] }));
    const rows = await fetchDailyMeta(args, spy);
    expect(rows.map((r) => r.date)).toEqual(["2026-12-01"]);
  });

  it("menolak paging.next di luar graph.facebook.com", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ data: [], paging: { next: "https://evil.example.com/x" } }));
    await expect(fetchDailyMeta(args, spy)).rejects.toBeInstanceOf(MetaApiError);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("campaignIds kosong → [] tanpa memanggil API", async () => {
    const spy = vi.fn<typeof fetch>();
    expect(await fetchDailyMeta({ ...args, campaignIds: [] }, spy)).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("fetchReach", () => {
  it("memakai query tanpa time_increment dan mengembalikan reach", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(json({ data: [{ reach: "5555" }] }));
    expect(await fetchReach(args, spy)).toBe(5555);
    const u = new URL(String(spy.mock.calls[0][0]));
    expect(u.searchParams.has("time_increment")).toBe(false);
    expect(u.searchParams.get("fields")).toContain("reach");
  });

  it("tanpa baris → 0; campaignIds kosong → 0 tanpa API", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(json({ data: [] }));
    expect(await fetchReach(args, spy)).toBe(0);
    const spy2 = vi.fn<typeof fetch>();
    expect(await fetchReach({ ...args, campaignIds: [] }, spy2)).toBe(0);
    expect(spy2).not.toHaveBeenCalled();
  });
});

describe("fetchActiveCampaignIds", () => {
  const a = { adAccountId: "123", campaignIds: ["1", "2", "3"], date: "2026-12-01" };

  it("menggabungkan ACTIVE dan spend>0 tanpa duplikat", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json({
          data: [
            { id: "1", effective_status: "ACTIVE" },
            { id: "3", effective_status: "PAUSED" },
          ],
        }),
      )
      .mockResolvedValueOnce(
        json({
          data: [
            { campaign_id: "2", spend: "100" },
            { campaign_id: "1", spend: "50" },
            { campaign_id: "3", spend: "0" },
          ],
        }),
      );
    expect(await fetchActiveCampaignIds(a, spy)).toEqual(["1", "2"]);
    const u1 = new URL(String(spy.mock.calls[0][0]));
    expect(JSON.parse(u1.searchParams.get("filtering")!)).toEqual([
      { field: "id", operator: "IN", value: ["1", "2", "3"] },
    ]);
    expect(u1.pathname).toBe("/v23.0/act_123/campaigns");
    expect(u1.searchParams.get("fields")).toBe("id,effective_status");
    const u2 = new URL(String(spy.mock.calls[1][0]));
    expect(u2.pathname).toBe("/v23.0/act_123/insights");
    expect(u2.searchParams.get("level")).toBe("campaign");
    expect(JSON.parse(u2.searchParams.get("time_range")!)).toEqual({
      since: "2026-12-01",
      until: "2026-12-01",
    });
  });

  it("mengabaikan id di luar campaignIds; kosong → [] tanpa API", async () => {
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ data: [{ id: "99", effective_status: "ACTIVE" }] }))
      .mockResolvedValueOnce(json({ data: [{ campaign_id: "98", spend: "5" }] }));
    expect(await fetchActiveCampaignIds(a, spy)).toEqual([]);
    const spy2 = vi.fn<typeof fetch>();
    expect(await fetchActiveCampaignIds({ ...a, campaignIds: [] }, spy2)).toEqual([]);
    expect(spy2).not.toHaveBeenCalled();
  });
});

describe("fetchAccountTimezone", () => {
  it("membaca timezone_name akun iklan dengan header Authorization", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(json({ id: "act_123", timezone_name: "America/Los_Angeles" }));
    expect(await fetchAccountTimezone("123", spy)).toBe("America/Los_Angeles");
    const [url, init] = spy.mock.calls[0];
    const u = new URL(String(url));
    expect(u.origin + u.pathname).toBe("https://graph.facebook.com/v23.0/act_123");
    expect(u.searchParams.get("fields")).toBe("timezone_name");
    expect(String(url)).not.toContain(TOKEN);
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("string kosong bila Meta tidak mengirim timezone_name", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(json({ id: "act_123" }));
    expect(await fetchAccountTimezone("123", spy)).toBe("");
  });
});

describe("Meta: ulang sekali untuk 429/5xx", () => {
  afterEach(() => vi.useRealTimers());

  it("503 lalu berhasil", async () => {
    vi.useFakeTimers();
    const spy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({ timezone_name: "Asia/Jakarta" }));
    const p = fetchAccountTimezone("123", spy);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toBe("Asia/Jakarta");
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("400 tidak diulang", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValue(json({ error: { message: "bad", code: 100 } }, 400));
    await expect(fetchAccountTimezone("123", spy)).rejects.toThrow("bad");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
