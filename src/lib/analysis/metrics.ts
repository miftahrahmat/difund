import { bagi } from "../format";
import type { AdCreative, AdPerf } from "../meta/ads";

export type AdMetrics = {
  ctr: number | null;
  cpc: number | null;
  costPerResult: number | null;
  hookRate: number | null;
  holdRate: number | null;
};

export function adMetrics(p: AdPerf, c?: AdCreative): AdMetrics {
  const nonVideo = (!c || c.videoId === "") && p.plays3s === 0;
  return {
    ctr: bagi(p.linkClicks, p.impressions),
    cpc: bagi(p.spend, p.linkClicks),
    costPerResult: bagi(p.spend, p.result),
    hookRate: nonVideo ? null : bagi(p.plays3s, p.impressions),
    holdRate: nonVideo ? null : bagi(p.thruplays, p.plays3s),
  };
}
