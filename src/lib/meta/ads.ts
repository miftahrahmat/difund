import type { ISODate } from "../dates";
import {
  actUrl,
  campaignFilter,
  getAll,
  getJson,
  graphUrl,
  num,
  sumAction,
  type Action,
} from "./graph";

export type AdPerf = {
  adId: string;
  adName: string;
  adsetName: string;
  campaignName: string;
  spend: number;
  reach: number;
  impressions: number;
  frequency: number;
  linkClicks: number;
  result: number;
  resultValue: number;
  plays3s: number;
  thruplays: number;
  qualityRanking: string;
  engagementRanking: string;
  conversionRanking: string;
};

export type AdCreative = {
  adId: string;
  status: string;
  thumbnailUrl: string;
  imageUrl: string;
  body: string;
  title: string;
  cta: string;
  videoId: string;
};

export type AdDaily = {
  adId: string;
  date: ISODate;
  spend: number;
  impressions: number;
  linkClicks: number;
  frequency: number;
  result: number;
};

type AdArgs = {
  adAccountId: string;
  campaignIds: string[];
  resultActionType: string;
  since: ISODate;
  until: ISODate;
};

type PerfRow = {
  ad_id?: string;
  ad_name?: string;
  adset_name?: string;
  campaign_name?: string;
  spend?: string;
  reach?: string;
  impressions?: string;
  frequency?: string;
  inline_link_clicks?: string;
  actions?: Action[];
  action_values?: Action[];
  video_thruplay_watched_actions?: Action[];
  quality_ranking?: string;
  engagement_rate_ranking?: string;
  conversion_rate_ranking?: string;
};

type DailyRow = {
  ad_id?: string;
  date_start?: string;
  spend?: string;
  impressions?: string;
  inline_link_clicks?: string;
  frequency?: string;
  actions?: Action[];
};

type CreativeEntry = {
  effective_status?: string;
  creative?: {
    thumbnail_url?: string;
    image_url?: string;
    body?: string;
    title?: string;
    call_to_action_type?: string;
    video_id?: string;
  };
};

const PERF_FIELDS =
  "ad_id,ad_name,adset_name,campaign_name,spend,reach,impressions,frequency,inline_link_clicks,actions,action_values,video_thruplay_watched_actions,quality_ranking,engagement_rate_ranking,conversion_rate_ranking";
const DAILY_FIELDS =
  "ad_id,spend,impressions,inline_link_clicks,frequency,actions";
const CREATIVE_FIELDS =
  "effective_status,creative{thumbnail_url,image_url,body,title,call_to_action_type,video_id}";
const CREATIVE_BATCH = 50;

export async function fetchAdPerf(
  args: AdArgs,
  fetchImpl: typeof fetch = fetch,
): Promise<AdPerf[]> {
  if (args.campaignIds.length === 0) return [];
  const url = actUrl(args.adAccountId, "insights", {
    level: "ad",
    time_range: JSON.stringify({ since: args.since, until: args.until }),
    filtering: campaignFilter(args.campaignIds),
    fields: PERF_FIELDS,
    limit: "200",
  });
  const rows = await getAll<PerfRow>(url, fetchImpl);
  return rows
    .filter((r) => r.ad_id)
    .map((r) => ({
      adId: r.ad_id as string,
      adName: r.ad_name ?? "",
      adsetName: r.adset_name ?? "",
      campaignName: r.campaign_name ?? "",
      spend: num(r.spend),
      reach: num(r.reach),
      impressions: num(r.impressions),
      frequency: num(r.frequency),
      linkClicks: num(r.inline_link_clicks),
      result: sumAction(r.actions, args.resultActionType),
      resultValue: sumAction(r.action_values, args.resultActionType),
      plays3s: sumAction(r.actions, "video_view"),
      thruplays: sumAction(r.video_thruplay_watched_actions, "video_view"),
      qualityRanking: r.quality_ranking ?? "",
      engagementRanking: r.engagement_rate_ranking ?? "",
      conversionRanking: r.conversion_rate_ranking ?? "",
    }));
}

export async function fetchAdDaily(
  args: AdArgs & { adIds: string[] },
  fetchImpl: typeof fetch = fetch,
): Promise<AdDaily[]> {
  if (args.adIds.length === 0) return [];
  const url = actUrl(args.adAccountId, "insights", {
    level: "ad",
    time_increment: "1",
    time_range: JSON.stringify({ since: args.since, until: args.until }),
    filtering: campaignFilter(args.adIds, "ad.id"),
    fields: DAILY_FIELDS,
    limit: "200",
  });
  const rows = await getAll<DailyRow>(url, fetchImpl);
  return rows
    .filter((r) => r.ad_id && r.date_start)
    .map((r) => ({
      adId: r.ad_id as string,
      date: r.date_start as string,
      spend: num(r.spend),
      impressions: num(r.impressions),
      linkClicks: num(r.inline_link_clicks),
      frequency: num(r.frequency),
      result: sumAction(r.actions, args.resultActionType),
    }));
}

export async function fetchAdCreatives(
  adIds: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, AdCreative>> {
  const out = new Map<string, AdCreative>();
  for (let i = 0; i < adIds.length; i += CREATIVE_BATCH) {
    const batch = adIds.slice(i, i + CREATIVE_BATCH);
    const body = (await getJson(
      graphUrl("", { ids: batch.join(","), fields: CREATIVE_FIELDS }),
      fetchImpl,
    )) as Record<string, CreativeEntry> | null;
    for (const id of batch) {
      const e = body?.[id];
      if (!e) continue;
      out.set(id, {
        adId: id,
        status: e.effective_status ?? "",
        thumbnailUrl: e.creative?.thumbnail_url ?? "",
        imageUrl: e.creative?.image_url ?? "",
        body: e.creative?.body ?? "",
        title: e.creative?.title ?? "",
        cta: e.creative?.call_to_action_type ?? "",
        videoId: e.creative?.video_id ?? "",
      });
    }
  }
  return out;
}
