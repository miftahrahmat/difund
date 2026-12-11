import { describe, expect, it } from "vitest";
import { toSegments, weekdaySegments } from "../../../src/lib/analysis/segments";
import type { BreakdownRow } from "../../../src/lib/meta/breakdowns";
import type { DailyMeta } from "../../../src/lib/meta/insights";

const row = (keys: Record<string, string>, spend: number, extra: Partial<BreakdownRow> = {}): BreakdownRow => ({
  keys, spend, impressions: 1000, linkClicks: 10, result: 2, ...extra,
});
const H = "hourly_stats_aggregated_by_advertiser_time_zone";

describe("toSegments", () => {
  it("jam: label HH.00 diurut jam naik", () => {
    const r = toSegments("jam", [row({ [H]: "10:00:00 - 10:59:59" }, 500), row({ [H]: "09:00:00 - 09:59:59" }, 100)]);
    expect(r.map((s) => s.label)).toEqual(["09.00", "10.00"]);
  });
  it("usiaGender", () => {
    const [s] = toSegments("usiaGender", [row({ age: "35-44", gender: "female" }, 100)]);
    expect(s.label).toBe("35-44 · Perempuan");
    expect(s.ctr).toBe(0.01);
    expect(s.costPerResult).toBe(50);
  });
  it("penempatan urut spend menurun", () => {
    const r = toSegments("penempatan", [
      row({ publisher_platform: "facebook", platform_position: "feed" }, 10),
      row({ publisher_platform: "instagram", platform_position: "instagram_reels" }, 90),
    ]);
    expect(r[0].label).toBe("Instagram · Reels");
    expect(r[1].label).toBe("Facebook · Feed");
  });
  it("provinsi apa adanya, spend menurun", () => {
    const r = toSegments("provinsi", [row({ region: "Bali" }, 1), row({ region: "Jawa Barat" }, 5)]);
    expect(r.map((s) => s.label)).toEqual(["Jawa Barat", "Bali"]);
  });
  it("pembagi nol menghasilkan null", () => {
    const [s] = toSegments("provinsi", [row({ region: "X" }, 5, { impressions: 0, result: 0 })]);
    expect(s.ctr).toBeNull();
    expect(s.costPerResult).toBeNull();
  });
});

describe("weekdaySegments", () => {
  const d = (date: string, spend: number): DailyMeta => ({ date, reach: 0, impressions: 100, linkClicks: 5, result: 1, resultValue: 0, spend });
  it("selalu 7 baris Senin-Minggu", () => {
    const r = weekdaySegments([d("2026-12-07", 100), d("2026-12-14", 50), d("2026-12-13", 7)]);
    expect(r.map((s) => s.label)).toEqual(["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]);
    expect(r[0]).toMatchObject({ spend: 150, impressions: 200, linkClicks: 10, result: 2 });
    expect(r[6].spend).toBe(7);
    expect(r[2]).toMatchObject({ spend: 0, ctr: null, costPerResult: null });
  });
  it("kosong tetap 7 baris", () => {
    expect(weekdaySegments([])).toHaveLength(7);
  });
});
