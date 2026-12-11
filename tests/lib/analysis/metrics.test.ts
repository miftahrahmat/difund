import { describe, expect, it } from "vitest";
import { adMetrics } from "../../../src/lib/analysis/metrics";
import type { AdCreative, AdPerf } from "../../../src/lib/meta/ads";

const base = { impressions: 2000, linkClicks: 40, spend: 200000, result: 4, plays3s: 500, thruplays: 120 } as AdPerf;

describe("adMetrics", () => {
  it("menghitung semua metrik iklan video", () => {
    expect(adMetrics(base, { videoId: "V1" } as AdCreative)).toEqual({ ctr: 0.02, cpc: 5000, costPerResult: 50000, hookRate: 0.25, holdRate: 0.24 });
  });
  it("hook/hold null untuk iklan non-video", () => {
    expect(adMetrics({ ...base, plays3s: 0, thruplays: 0 }, { videoId: "" } as AdCreative)).toMatchObject({ hookRate: null, holdRate: null });
    expect(adMetrics({ ...base, plays3s: 0, thruplays: 0 })).toMatchObject({ hookRate: null, holdRate: null });
  });
  it("hook dihitung bila ada putaran meski videoId kosong", () => {
    expect(adMetrics(base, { videoId: "" } as AdCreative).hookRate).toBe(0.25);
  });
  it("pembagian nol menghasilkan null", () => {
    expect(adMetrics({ ...base, impressions: 0, linkClicks: 0, result: 0 })).toMatchObject({ ctr: null, cpc: null, costPerResult: null });
  });
});
