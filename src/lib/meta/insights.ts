import type { ISODate } from "../dates";
import {
  MetaApiError,
  actUrl,
  campaignFilter,
  getAll,
  getJson,
  num,
  sumAction,
  type Action,
} from "./graph";

export { MetaApiError };

export type DailyMeta = {
  date: ISODate;
  reach: number;
  impressions: number;
  linkClicks: number;
  result: number;
  resultValue: number;
  spend: number;
};

type Row = {
  date_start?: string;
  reach?: string;
  impressions?: string;
  inline_link_clicks?: string;
  spend?: string;
  actions?: Action[];
  action_values?: Action[];
  campaign_id?: string;
};

const INSIGHT_FIELDS =
  "reach,impressions,inline_link_clicks,spend,actions,action_values";

export async function fetchDailyMeta(
  args: {
    adAccountId: string;
    campaignIds: string[];
    resultActionType: string;
    since: ISODate;
    until: ISODate;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<DailyMeta[]> {
  if (args.campaignIds.length === 0) return [];
  const url = actUrl(args.adAccountId, "insights", {
    level: "account",
    time_increment: "1",
    time_range: JSON.stringify({ since: args.since, until: args.until }),
    filtering: campaignFilter(args.campaignIds),
    fields: INSIGHT_FIELDS,
    limit: "100",
  });
  const rows = await getAll<Row>(url, fetchImpl);
  return rows
    .filter((r) => r.date_start)
    .map((r) => ({
      date: r.date_start as string,
      reach: num(r.reach),
      impressions: num(r.impressions),
      linkClicks: num(r.inline_link_clicks),
      result: sumAction(r.actions, args.resultActionType),
      resultValue: sumAction(r.action_values, args.resultActionType),
      spend: num(r.spend),
    }));
}

export async function fetchReach(
  args: {
    adAccountId: string;
    campaignIds: string[];
    since: ISODate;
    until: ISODate;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<number> {
  if (args.campaignIds.length === 0) return 0;
  const url = actUrl(args.adAccountId, "insights", {
    level: "account",
    time_range: JSON.stringify({ since: args.since, until: args.until }),
    filtering: campaignFilter(args.campaignIds),
    fields: INSIGHT_FIELDS,
    limit: "100",
  });
  const rows = await getAll<Row>(url, fetchImpl);
  return rows.length > 0 ? num(rows[0].reach) : 0;
}

/** Zona waktu akun iklan (mis. "Asia/Jakarta"); string kosong bila tidak dikirim Meta. */
export async function fetchAccountTimezone(
  adAccountId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const url = actUrl(adAccountId, "", { fields: "timezone_name" });
  const body = (await getJson(url, fetchImpl)) as { timezone_name?: unknown } | null;
  return typeof body?.timezone_name === "string" ? body.timezone_name : "";
}

export async function fetchActiveCampaignIds(
  args: { adAccountId: string; campaignIds: string[]; date: ISODate },
  fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  if (args.campaignIds.length === 0) return [];
  const allowed = new Set(args.campaignIds);
  const filtering = campaignFilter(args.campaignIds);

  const campaigns = await getAll<{ id: string; effective_status?: string }>(
    actUrl(args.adAccountId, "campaigns", {
      filtering: campaignFilter(args.campaignIds, "id"),
      fields: "id,effective_status",
      limit: "100",
    }),
    fetchImpl,
  );
  const spending = await getAll<Row>(
    actUrl(args.adAccountId, "insights", {
      level: "campaign",
      time_range: JSON.stringify({ since: args.date, until: args.date }),
      filtering,
      fields: "campaign_id,spend",
      limit: "100",
    }),
    fetchImpl,
  );

  const result: string[] = [];
  const add = (id: string | undefined) => {
    if (id && allowed.has(id) && !result.includes(id)) result.push(id);
  };
  for (const c of campaigns) if (c.effective_status === "ACTIVE") add(c.id);
  for (const r of spending) if (num(r.spend) > 0) add(r.campaign_id);
  return result;
}
