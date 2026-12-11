import type { Program } from "../config/types";
import { daysInMonth, eachDate, groupByMonth, type ISODate } from "../dates";
import { bagi } from "../format";
import {
  fetchAdCreatives,
  fetchAdDaily,
  fetchAdPerf,
  type AdCreative,
  type AdPerf,
} from "../meta/ads";
import {
  fetchActivities,
  fetchBreakdown,
  type Activity,
} from "../meta/breakdowns";
import { fetchDailyMeta } from "../meta/insights";
import { loadProgramMonth } from "../report/dashboard";
import { safeMessage } from "../safeMessage";
import type { SheetsGateway } from "../sheets/gateway";
import { checkFatigue, fatigueWindows, type FatigueCheck } from "./fatigue";
import { adMetrics, type AdMetrics } from "./metrics";
import { toSegments, weekdaySegments, type Segmen } from "./segments";

export type Section<T> = { ok: true; data: T } | { ok: false; error: string };

export type KontenIklan = AdPerf & {
  creative: AdCreative | null;
  metrics: AdMetrics;
  kelelahan: FatigueCheck;
};

export type KelelahanItem = {
  adId: string;
  adName: string;
  thumbnailUrl: string;
  check: FatigueCheck;
  harian: { date: ISODate; ctr: number | null; frequency: number; costPerResult: number | null }[];
};

export type DonasiRingkas = {
  biaya: number;
  isiForm: number;
  transaksi: number;
  donaturBaru: number;
  raihanWeb: number;
};

export type Bahan = {
  programId: string;
  since: ISODate;
  until: ISODate;
  resultActionType: string;
  adaKampanye: boolean;
  konten: Section<KontenIklan[]>;
  kelelahan: Section<KelelahanItem[]>;
  audiens: Section<{ usiaGender: Segmen[]; penempatan: Segmen[]; provinsi: Segmen[] }>;
  waktu: Section<{ jam: Segmen[]; hari: Segmen[] }>;
  riwayat: Section<Activity[]>;
  donasi: Section<DonasiRingkas>;
  catatan: string[];
  /** true hanya bila semua bagian ok dan tidak ada data pendukung (creative/kelelahan) yang gagal dimuat. */
  lengkap: boolean;
};

export type BahanDeps = { gw: SheetsGateway; fetchImpl?: typeof fetch };

export const CATATAN_DONASI =
  "Donasi dari Metabase hanya tersedia per program, tidak bisa dipecah per iklan. Per iklan hanya ada result dari pixel Meta.";

const TOP_KELELAHAN = 5;

async function section<T>(fn: () => Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: safeMessage(e) };
  }
}

const ok = <T>(data: T): Section<T> => ({ ok: true, data });

/** Rentang tanggal sebuah bulan (month = tanggal 1) dipotong sampai kemarin; null bila bulan belum mulai. */
export function monthRange(month: ISODate, yesterday: ISODate): { since: ISODate; until: ISODate } | null {
  if (month > yesterday) return null;
  const last = `${month.slice(0, 8)}${String(daysInMonth(month)).padStart(2, "0")}`;
  return { since: month, until: last < yesterday ? last : yesterday };
}

type Args = {
  adAccountId: string;
  campaignIds: string[];
  resultActionType: string;
  since: ISODate;
  until: ISODate;
};

async function loadDonasi(
  gw: SheetsGateway,
  program: Program,
  since: ISODate,
  until: ISODate,
): Promise<DonasiRingkas> {
  const sum: DonasiRingkas = { biaya: 0, isiForm: 0, transaksi: 0, donaturBaru: 0, raihanWeb: 0 };
  const groups = groupByMonth(eachDate(since, until));
  const results = await Promise.all(
    [...groups.values()].map((dates) =>
      loadProgramMonth(gw, program, `${dates[0].slice(0, 8)}01`),
    ),
  );
  for (const r of results) {
    if (r.error) throw new Error(r.error);
    for (const d of r.month?.days ?? []) {
      if (d.date < since || d.date > until) continue;
      sum.biaya += d.biaya;
      sum.isiForm += d.isiForm;
      sum.transaksi += d.transaksi;
      sum.donaturBaru += d.donaturBaru;
      sum.raihanWeb += d.raihanWeb;
    }
  }
  return sum;
}

export async function loadBahan(
  input: { program: Program; campaignIds: string[]; since: ISODate; until: ISODate },
  deps: BahanDeps,
): Promise<Bahan> {
  const { program, campaignIds, since, until } = input;
  const { gw, fetchImpl } = deps;
  const adaKampanye = campaignIds.length > 0;
  const base = {
    programId: program.id,
    since,
    until,
    resultActionType: program.metaResultActionType,
    adaKampanye,
    catatan: [CATATAN_DONASI],
  };
  const donasiP = section(() => loadDonasi(gw, program, since, until));

  if (!adaKampanye) {
    const donasi = await donasiP;
    return {
      ...base,
      konten: ok([]),
      kelelahan: ok([]),
      audiens: ok({ usiaGender: [], penempatan: [], provinsi: [] }),
      waktu: ok({ jam: [], hari: weekdaySegments([]) }),
      riwayat: ok([]),
      donasi,
      lengkap: donasi.ok,
    };
  }

  const args: Args = {
    adAccountId: program.metaAdAccountId,
    campaignIds,
    resultActionType: program.metaResultActionType,
    since,
    until,
  };
  const win = fatigueWindows(until);
  const byId = (rows: AdPerf[]) => new Map(rows.map((r) => [r.adId, r]));

  const perfP = fetchAdPerf(args, fetchImpl);
  const recentP = fetchAdPerf({ ...args, ...win.recent }, fetchImpl);
  const prevP = fetchAdPerf({ ...args, ...win.previous }, fetchImpl);
  type CreativeResult = { map: Map<string, AdCreative>; error?: string };
  const creativesP: Promise<CreativeResult> = perfP.then(
    (rows) =>
      fetchAdCreatives(rows.map((r) => r.adId), fetchImpl).then(
        (map): CreativeResult => ({ map }),
        (e): CreativeResult => ({ map: new Map<string, AdCreative>(), error: safeMessage(e) }),
      ),
    (): CreativeResult => ({ map: new Map<string, AdCreative>() }),
  );
  // Jendela kelelahan: bila salah satu gagal, semua iklan memakai pemeriksaan tanpa data.
  type WindowResult = { r: Map<string, AdPerf>; p: Map<string, AdPerf>; error?: string };
  const windowsP: Promise<WindowResult> = Promise.allSettled([recentP, prevP]).then(([rr, pr]) => {
    if (rr.status === "fulfilled" && pr.status === "fulfilled") {
      return { r: byId(rr.value), p: byId(pr.value) };
    }
    const reason = rr.status === "rejected" ? rr.reason : (pr as PromiseRejectedResult).reason;
    return { r: new Map(), p: new Map(), error: safeMessage(reason) };
  });
  // Hindari unhandled rejection bila hanya sebagian yang dipakai.
  perfP.catch(() => undefined);

  const konten = section(async () => {
    const [perf, { r, p }, { map: creatives }] = await Promise.all([perfP, windowsP, creativesP]);
    return [...perf]
      .sort((a, b) => b.spend - a.spend)
      .map((row): KontenIklan => {
        const creative = creatives.get(row.adId) ?? null;
        return {
          ...row,
          creative,
          metrics: adMetrics(row, creative ?? undefined),
          kelelahan: checkFatigue(r.get(row.adId), p.get(row.adId)),
        };
      });
  });

  const kelelahan = section(async () => {
    const [perf, { r, p }, { map: creatives }] = await Promise.all([perfP, windowsP, creativesP]);
    const top = [...perf].sort((a, b) => b.spend - a.spend).slice(0, TOP_KELELAHAN);
    const daily = await fetchAdDaily({ ...args, adIds: top.map((t) => t.adId) }, fetchImpl);
    return top.map((t): KelelahanItem => {
      const c = creatives.get(t.adId);
      return {
        adId: t.adId,
        adName: t.adName,
        thumbnailUrl: c?.thumbnailUrl || c?.imageUrl || "",
        check: checkFatigue(r.get(t.adId), p.get(t.adId)),
        harian: daily
          .filter((d) => d.adId === t.adId)
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((d) => ({
            date: d.date,
            ctr: bagi(d.linkClicks, d.impressions),
            frequency: d.frequency,
            costPerResult: bagi(d.spend, d.result),
          })),
      };
    });
  });

  const bd = (kind: "usiaGender" | "penempatan" | "provinsi" | "jam") =>
    fetchBreakdown(args, kind, fetchImpl).then((rows) => toSegments(kind, rows));

  const audiens = section(async () => {
    const [usiaGender, penempatan, provinsi] = await Promise.all([
      bd("usiaGender"),
      bd("penempatan"),
      bd("provinsi"),
    ]);
    return { usiaGender, penempatan, provinsi };
  });

  const waktu = section(async () => {
    const [jam, harian] = await Promise.all([bd("jam"), fetchDailyMeta(args, fetchImpl)]);
    return { jam, hari: weekdaySegments(harian) };
  });

  const riwayat = section(() =>
    fetchActivities({ adAccountId: program.metaAdAccountId, since, until }, fetchImpl),
  );

  const [k, kl, au, wa, ri, don] = await Promise.all([konten, kelelahan, audiens, waktu, riwayat, donasiP]);
  const catatan = [...base.catatan];
  let fallback = false;
  if (k.ok || kl.ok) {
    const [cr, win] = await Promise.all([creativesP, windowsP]);
    if (cr.error !== undefined) {
      fallback = true;
      catatan.push(`Creative iklan gagal dimuat: ${cr.error}`);
    }
    if (win.error !== undefined) {
      fallback = true;
      catatan.push(`Data kelelahan 7 hari gagal dimuat: ${win.error}`);
    }
  }
  const lengkap = !fallback && [k, kl, au, wa, ri, don].every((x) => x.ok);
  return { ...base, catatan, konten: k, kelelahan: kl, audiens: au, waktu: wa, riwayat: ri, donasi: don, lengkap };
}
