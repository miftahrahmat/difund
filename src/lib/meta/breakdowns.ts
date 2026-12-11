import type { ISODate } from "../dates";
import {
  actUrl,
  campaignFilter,
  getAll,
  getJson,
  num,
  sumAction,
  type Action,
} from "./graph";

export type BreakdownKind = "usiaGender" | "penempatan" | "provinsi" | "jam";

export const BREAKDOWN_PARAM: Record<BreakdownKind, string> = {
  usiaGender: "age,gender",
  penempatan: "publisher_platform,platform_position",
  provinsi: "region",
  jam: "hourly_stats_aggregated_by_advertiser_time_zone",
};

export type BreakdownRow = {
  keys: Record<string, string>;
  spend: number;
  impressions: number;
  linkClicks: number;
  result: number;
};

export type Activity = {
  time: string;
  type: string;
  label: string;
  objectName: string;
  objectType: string;
};

type InsightRow = {
  spend?: string;
  impressions?: string;
  inline_link_clicks?: string;
  actions?: Action[];
  [key: string]: unknown;
};

type ActivityRow = {
  event_type?: string;
  event_time?: string;
  translated_event_type?: string;
  object_name?: string;
  object_type?: string;
};

const BREAKDOWN_FIELDS = "spend,impressions,inline_link_clicks,actions";
const ACTIVITY_FIELDS =
  "event_type,event_time,translated_event_type,object_name,object_type";
const WIB_OFFSET_S = 7 * 3600;

function dayStartWib(date: ISODate): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 1000 - WIB_OFFSET_S;
}

export async function fetchBreakdown(
  args: {
    adAccountId: string;
    campaignIds: string[];
    resultActionType: string;
    since: ISODate;
    until: ISODate;
  },
  kind: BreakdownKind,
  fetchImpl: typeof fetch = fetch,
): Promise<BreakdownRow[]> {
  if (args.campaignIds.length === 0) return [];
  const param = BREAKDOWN_PARAM[kind];
  const url = actUrl(args.adAccountId, "insights", {
    level: "account",
    breakdowns: param,
    time_range: JSON.stringify({ since: args.since, until: args.until }),
    filtering: campaignFilter(args.campaignIds),
    fields: BREAKDOWN_FIELDS,
    limit: "500",
  });
  const rows = await getAll<InsightRow>(url, fetchImpl);
  const names = param.split(",");
  return rows.map((r) => {
    const keys: Record<string, string> = {};
    for (const n of names) {
      if (n in r) keys[n] = String(r[n]);
    }
    return {
      keys,
      spend: num(r.spend),
      impressions: num(r.impressions),
      linkClicks: num(r.inline_link_clicks),
      result: sumAction(r.actions, args.resultActionType),
    };
  });
}

export async function fetchActivities(
  args: { adAccountId: string; since: ISODate; until: ISODate },
  fetchImpl: typeof fetch = fetch,
): Promise<Activity[]> {
  const url = actUrl(args.adAccountId, "activities", {
    fields: ACTIVITY_FIELDS,
    since: String(dayStartWib(args.since)),
    until: String(dayStartWib(args.until) + 86400 - 1),
    limit: "100",
  });
  // Hanya halaman pertama (100 aktivitas terbaru).
  const page = (await getJson(url, fetchImpl)) as { data?: ActivityRow[] } | null;
  return (page?.data ?? []).map((r) => ({
    time: r.event_time ?? "",
    type: r.event_type ?? "",
    label: r.translated_event_type || r.event_type || "",
    objectName: r.object_name ?? "",
    objectType: r.object_type ?? "",
  }));
}
