import type { ISODate } from "../dates";
import {
  MetaApiError,
  actUrl,
  campaignFilter,
  getAll,
  getJson,
  graphUrl,
  num,
  sumAction,
  type Action,
} from "./graph";

/** Angka satu iklan dalam satu periode (insights level ad). */
export type AngkaIklan = {
  adId: string;
  adsetId: string;
  campaignId: string;
  belanja: number;
  hasil: number;
  impressions: number;
  linkClicks: number;
  frekuensi: number;
  kualitas: string;
};

/** `anggaranHarianMeta` dalam satuan Graph (lihat dariSatuanMeta); null bila tidak ada anggaran harian. */
export type StrukturIklan = { id: string; nama: string; status: string; dibuat: string };
export type StrukturAdset = StrukturIklan & { anggaranHarianMeta: number | null; iklan: StrukturIklan[] };
export type StrukturKampanye = StrukturIklan & { anggaranHarianMeta: number | null; adset: StrukturAdset[] };

type Row = {
  ad_id?: string;
  adset_id?: string;
  campaign_id?: string;
  spend?: string;
  impressions?: string;
  inline_link_clicks?: string;
  frequency?: string;
  quality_ranking?: string;
  actions?: Action[];
};

const FIELDS = "ad_id,adset_id,campaign_id,spend,impressions,inline_link_clicks,frequency,quality_ranking,actions";

/** Satu panggilan insights level ad untuk semua kampanye (plus halaman berikutnya). */
export async function fetchAngkaIklan(
  args: {
    adAccountId: string;
    campaignIds: string[];
    resultActionType: string;
    periode: { since: ISODate; until: ISODate } | "maksimum";
  },
  f: typeof fetch = fetch,
): Promise<AngkaIklan[]> {
  if (args.campaignIds.length === 0) return [];
  const url = actUrl(args.adAccountId, "insights", {
    level: "ad",
    ...(args.periode === "maksimum"
      ? { date_preset: "maximum" }
      : { time_range: JSON.stringify({ since: args.periode.since, until: args.periode.until }) }),
    filtering: campaignFilter(args.campaignIds),
    fields: FIELDS,
    limit: "200",
  });
  const rows = await getAll<Row>(url, f);
  return rows
    .filter((r) => r.ad_id)
    .map((r) => ({
      adId: r.ad_id as string,
      adsetId: r.adset_id ?? "",
      campaignId: r.campaign_id ?? "",
      belanja: num(r.spend),
      hasil: sumAction(r.actions, args.resultActionType),
      impressions: num(r.impressions),
      linkClicks: num(r.inline_link_clicks),
      frekuensi: num(r.frequency),
      kualitas: r.quality_ranking ?? "",
    }));
}

type Mentah = Record<string, unknown>;
type Edge = { data?: Mentah[]; paging?: { next?: string } };

const DASAR = "id,name,effective_status,created_time";
const STRUKTUR_FIELDS = `${DASAR},daily_budget,adsets.limit(100){${DASAR},daily_budget},ads.limit(200){${DASAR},adset_id}`;
/** Batas `?ids=` Graph API. */
const IDS_BATCH = 50;

/** Isi edge bersarang beserta halaman berikutnya (bila Meta memotongnya). */
async function isiEdge(edge: Edge | undefined, f: typeof fetch): Promise<Mentah[]> {
  const out = [...(edge?.data ?? [])];
  const next = edge?.paging?.next;
  if (next) {
    if (new URL(next).origin !== "https://graph.facebook.com") {
      throw new MetaApiError("Meta API: URL halaman berikutnya tidak dipercaya");
    }
    out.push(...(await getAll<Mentah>(next, f)));
  }
  return out;
}

function anggaranMeta(v: unknown): number | null {
  const n = Number(v);
  return v === undefined || v === null || !Number.isFinite(n) || n === 0 ? null : n;
}

const dasar = (o: Mentah): StrukturIklan => ({
  id: String(o.id ?? ""),
  nama: String(o.name ?? ""),
  status: String(o.effective_status ?? ""),
  dibuat: String(o.created_time ?? ""),
});

/**
 * Kampanye, ad set, dan iklan beserta status, tanggal dibuat, dan anggaran harian. Satu panggilan `?ids=` per 50
 * kampanye dengan edge bersarang; urutan mengikuti `campaignIds`, kampanye yang tidak terbaca dilewati.
 */
export async function fetchStrukturIklan(campaignIds: string[], f: typeof fetch = fetch): Promise<StrukturKampanye[]> {
  const out: StrukturKampanye[] = [];
  for (let i = 0; i < campaignIds.length; i += IDS_BATCH) {
    const batch = campaignIds.slice(i, i + IDS_BATCH);
    const res = (await getJson(graphUrl("", { ids: batch.join(","), fields: STRUKTUR_FIELDS }), f)) as Record<
      string,
      Mentah & { adsets?: Edge; ads?: Edge }
    > | null;
    for (const id of batch) {
      const k = res?.[id];
      if (!k) continue;
      const adsets = await isiEdge(k.adsets, f);
      const ads = await isiEdge(k.ads, f);
      out.push({
        ...dasar(k),
        anggaranHarianMeta: anggaranMeta(k.daily_budget),
        adset: adsets.map((s) => {
          const sid = String(s.id ?? "");
          return {
            ...dasar(s),
            anggaranHarianMeta: anggaranMeta(s.daily_budget),
            iklan: ads.filter((a) => String(a.adset_id ?? "") === sid).map(dasar),
          };
        }),
      });
    }
  }
  return out;
}
