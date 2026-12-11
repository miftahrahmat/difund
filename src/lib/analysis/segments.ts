import { bagi } from "../format";
import type { BreakdownKind, BreakdownRow } from "../meta/breakdowns";
import type { DailyMeta } from "../meta/insights";
import { genderLabel, placementLabel } from "./labels";

export type Segmen = {
  label: string;
  spend: number;
  impressions: number;
  linkClicks: number;
  result: number;
  ctr: number | null;
  costPerResult: number | null;
};

const HOUR_KEY = "hourly_stats_aggregated_by_advertiser_time_zone";

function segmen(
  label: string,
  t: { spend: number; impressions: number; linkClicks: number; result: number },
): Segmen {
  return {
    label,
    spend: t.spend,
    impressions: t.impressions,
    linkClicks: t.linkClicks,
    result: t.result,
    ctr: bagi(t.linkClicks, t.impressions),
    costPerResult: bagi(t.spend, t.result),
  };
}

function labelFor(kind: BreakdownKind, keys: Record<string, string>): string {
  switch (kind) {
    case "usiaGender":
      return `${keys.age ?? ""} · ${genderLabel(keys.gender ?? "")}`;
    case "penempatan":
      return placementLabel(keys.publisher_platform ?? "", keys.platform_position ?? "");
    case "provinsi":
      return keys.region ?? "";
    case "jam":
      return `${(keys[HOUR_KEY] ?? "").slice(0, 2)}.00`;
  }
}

export function toSegments(kind: BreakdownKind, rows: BreakdownRow[]): Segmen[] {
  const out = rows.map((r) => segmen(labelFor(kind, r.keys), r));
  if (kind === "jam") out.sort((a, b) => a.label.localeCompare(b.label));
  else out.sort((a, b) => b.spend - a.spend);
  return out;
}

const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

export function weekdaySegments(days: DailyMeta[]): Segmen[] {
  const tot = HARI.map(() => ({ spend: 0, impressions: 0, linkClicks: 0, result: 0 }));
  for (const d of days) {
    const [y, m, dd] = d.date.split("-").map(Number);
    const idx = (new Date(Date.UTC(y, m - 1, dd)).getUTCDay() + 6) % 7; // Senin = 0
    tot[idx].spend += d.spend;
    tot[idx].impressions += d.impressions;
    tot[idx].linkClicks += d.linkClicks;
    tot[idx].result += d.result;
  }
  return HARI.map((h, i) => segmen(h, tot[i]));
}
