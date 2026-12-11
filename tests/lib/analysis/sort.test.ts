import { describe, expect, it } from "vitest";
import { sortKonten } from "../../../src/lib/analysis/sort";
import type { KontenIklan } from "../../../src/lib/analysis/bahan";

function item(adId: string, over: Partial<KontenIklan> = {}, metrics: Partial<KontenIklan["metrics"]> = {}): KontenIklan {
  return {
    adId,
    adName: adId,
    adsetName: "",
    campaignName: "",
    spend: 0,
    reach: 0,
    impressions: 0,
    frequency: 0,
    linkClicks: 0,
    result: 0,
    resultValue: 0,
    plays3s: 0,
    thruplays: 0,
    qualityRanking: "",
    engagementRanking: "",
    conversionRanking: "",
    creative: null,
    kelelahan: { lelah: false, frekuensi: 0, ctrBaru: null, ctrSebelumnya: null, turun: null },
    ...over,
    metrics: { ctr: null, cpc: null, costPerResult: null, hookRate: null, holdRate: null, ...metrics },
  };
}

let n = 0;
const a = (costPerResult: number | null) => item(`X${n++}`, {}, { costPerResult });
const cpr = (k: KontenIklan) => k.metrics.costPerResult;

describe("sortKonten", () => {
  it("null selalu di akhir, naik maupun turun", () => {
    expect(sortKonten([a(null), a(3), a(1)], "costPerResult", "asc").map(cpr)).toEqual([1, 3, null]);
    expect(sortKonten([a(null), a(3), a(1)], "costPerResult", "desc").map(cpr)).toEqual([3, 1, null]);
  });

  it("mengurutkan metrik langsung seperti spend, result, dan frekuensi", () => {
    const items = [
      item("A2", { spend: 100, result: 9, frequency: 1.2 }),
      item("A1", { spend: 500, result: 2, frequency: 3.4 }),
      item("A3", { spend: 50, result: 5, frequency: 2.1 }),
    ];
    expect(sortKonten(items, "spend", "desc")[0].adId).toBe("A1");
    expect(sortKonten(items, "spend", "asc").map((k) => k.adId)).toEqual(["A3", "A2", "A1"]);
    expect(sortKonten(items, "result", "desc").map((k) => k.adId)).toEqual(["A2", "A3", "A1"]);
    expect(sortKonten(items, "frequency", "asc").map((k) => k.adId)).toEqual(["A2", "A3", "A1"]);
  });

  it("mengurutkan metrik turunan dan tidak mengubah array asal", () => {
    const items = [
      item("B1", {}, { ctr: 0.01, hookRate: null }),
      item("B2", {}, { ctr: 0.03, hookRate: 0.2 }),
      item("B3", {}, { ctr: null, hookRate: 0.4 }),
    ];
    const before = items.map((k) => k.adId);
    expect(sortKonten(items, "ctr", "desc").map((k) => k.adId)).toEqual(["B2", "B1", "B3"]);
    expect(sortKonten(items, "hookRate", "asc").map((k) => k.adId)).toEqual(["B2", "B3", "B1"]);
    expect(items.map((k) => k.adId)).toEqual(before);
  });
});
