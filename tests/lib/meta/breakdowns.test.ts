import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import {
  fetchActivities,
  fetchBreakdown,
} from "../../../src/lib/meta/breakdowns";

const saved = { ...process.env };

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@example.org",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: "sheet",
    META_ACCESS_TOKEN: "TOKEN-RAHASIA-123",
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

describe("fetchBreakdown", () => {
  it("jam: level account, parameter breakdowns benar, keys berisi nilai breakdown", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValueOnce(
      json({
        data: [
          {
            hourly_stats_aggregated_by_advertiser_time_zone:
              "09:00:00 - 09:59:59",
            spend: "1000",
            impressions: "50",
            inline_link_clicks: "2",
            actions: [{ action_type: "purchase", value: "1" }],
          },
        ],
      }),
    );
    const rows = await fetchBreakdown(args, "jam", spy);
    const url = new URL(spy.mock.calls[0][0] as string);
    expect(url.searchParams.get("level")).toBe("account");
    expect(url.searchParams.get("breakdowns")).toBe(
      "hourly_stats_aggregated_by_advertiser_time_zone",
    );
    expect(url.searchParams.get("filtering")).toContain('"campaign.id"');
    expect(rows[0]).toEqual({
      keys: {
        hourly_stats_aggregated_by_advertiser_time_zone: "09:00:00 - 09:59:59",
      },
      spend: 1000,
      impressions: 50,
      linkClicks: 2,
      result: 1,
    });
  });

  it("usiaGender menyimpan dua kunci age dan gender", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValueOnce(
      json({
        data: [
          { age: "35-44", gender: "female", spend: "5", impressions: "10" },
        ],
      }),
    );
    const rows = await fetchBreakdown(args, "usiaGender", spy);
    expect(rows[0].keys).toEqual({ age: "35-44", gender: "female" });
  });

  it("tanpa kampanye tidak memanggil Meta", async () => {
    const spy = vi.fn<typeof fetch>();
    expect(
      await fetchBreakdown({ ...args, campaignIds: [] }, "provinsi", spy),
    ).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("fetchActivities", () => {
  it("mengirim since/until sebagai detik Unix WIB dan memetakan event", async () => {
    const spy = vi.fn<typeof fetch>().mockResolvedValueOnce(
      json({
        data: [
          {
            event_type: "update_ad_set_budget",
            event_time: "2026-12-03T02:15:00+0000",
            translated_event_type: "Anggaran ad set diubah",
            object_name: "Adset X",
            object_type: "ADSET",
          },
          {
            event_type: "create_ad",
            event_time: "2026-12-02T01:00:00+0000",
            object_name: "Iklan Y",
            object_type: "AD",
          },
        ],
        paging: { next: "https://graph.facebook.com/next" },
      }),
    );
    const list = await fetchActivities(
      { adAccountId: "123", since: "2026-12-01", until: "2026-12-07" },
      spy,
    );
    expect(spy).toHaveBeenCalledTimes(1);
    const url = new URL(spy.mock.calls[0][0] as string);
    expect(url.pathname).toBe("/v23.0/act_123/activities");
    expect(url.searchParams.get("limit")).toBe("100");
    expect(url.searchParams.get("since")).toBe(
      String(Date.UTC(2026, 10, 30, 17) / 1000),
    );
    expect(url.searchParams.get("until")).toBe(
      String(Date.UTC(2026, 11, 7, 16, 59, 59) / 1000),
    );
    expect(list[0]).toEqual({
      time: "2026-12-03T02:15:00+0000",
      type: "update_ad_set_budget",
      label: "Anggaran ad set diubah",
      objectName: "Adset X",
      objectType: "ADSET",
    });
    expect(list[1].label).toBe("create_ad");
  });
});
