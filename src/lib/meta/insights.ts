import { getEnv } from "../env";
import { fetchWithRetry } from "../fetchRetry";
import type { ISODate } from "../dates";

export type DailyMeta = {
  date: ISODate;
  reach: number;
  impressions: number;
  linkClicks: number;
  result: number;
  resultValue: number;
  spend: number;
};

export class MetaApiError extends Error {
  code?: number;
  constructor(message: string, code?: number) {
    super(message);
    this.name = "MetaApiError";
    this.code = code;
  }
}

type Action = { action_type?: string; value?: string };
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
type Page<T> = { data?: T[]; paging?: { next?: string } };

const INSIGHT_FIELDS =
  "reach,impressions,inline_link_clicks,spend,actions,action_values";

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function sumAction(list: Action[] | undefined, type: string): number {
  return (list ?? [])
    .filter((a) => a.action_type === type)
    .reduce((acc, a) => acc + num(a.value), 0);
}

async function getJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const res = await fetchWithRetry(fetchImpl, url, {
    headers: { Authorization: `Bearer ${getEnv().META_ACCESS_TOKEN}` },
  });
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new MetaApiError(
      `Meta API: respons tidak valid (HTTP ${res.status})`,
    );
  }
  const err = (body as { error?: { message?: string; code?: number } } | null)
    ?.error;
  if (err) {
    throw new MetaApiError(
      `Meta API: ${err.message ?? "kesalahan tidak diketahui"}`,
      err.code,
    );
  }
  if (!res.ok)
    throw new MetaApiError(`Meta API: permintaan gagal (HTTP ${res.status})`);
  return body;
}

async function getAll<T>(url: string, fetchImpl: typeof fetch): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = url;
  while (next) {
    const page = (await getJson(next, fetchImpl)) as Page<T>;
    out.push(...(page.data ?? []));
    next = page.paging?.next;
    if (next && new URL(next).origin !== "https://graph.facebook.com") {
      throw new MetaApiError(
        "Meta API: URL halaman berikutnya tidak dipercaya",
      );
    }
  }
  return out;
}

function baseUrl(
  adAccountId: string,
  edge: string,
  params: Record<string, string>,
): string {
  const q = new URLSearchParams(params);
  return `https://graph.facebook.com/${getEnv().META_API_VERSION}/act_${adAccountId}/${edge}?${q}`;
}

function campaignFilter(ids: string[], field = "campaign.id"): string {
  return JSON.stringify([{ field, operator: "IN", value: ids }]);
}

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
  const url = baseUrl(args.adAccountId, "insights", {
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
  const url = baseUrl(args.adAccountId, "insights", {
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
  const q = new URLSearchParams({ fields: "timezone_name" });
  const url = `https://graph.facebook.com/${getEnv().META_API_VERSION}/act_${adAccountId}?${q}`;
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
    baseUrl(args.adAccountId, "campaigns", {
      filtering: campaignFilter(args.campaignIds, "id"),
      fields: "id,effective_status",
      limit: "100",
    }),
    fetchImpl,
  );
  const spending = await getAll<Row>(
    baseUrl(args.adAccountId, "insights", {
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
