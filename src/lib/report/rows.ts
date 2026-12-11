import type { ISODate } from "../dates";
import type { DailyMeta } from "../meta/insights";
import type { DailyWeb } from "../metabase/card";

export type DailyRow = {
  date: ISODate;
  B: number;
  C: number;
  D: number;
  E: number;
  F: number;
  G: number;
  H: number;
  O: number;
  P: number;
  Q: number;
};

function emptyRow(date: ISODate): DailyRow {
  return { date, B: 0, C: 0, D: 0, E: 0, F: 0, G: 0, H: 0, O: 0, P: 0, Q: 0 };
}

/**
 * Gabungkan data Meta dan web per tanggal. Hasil mengikuti urutan `dates`;
 * tanggal tanpa data bernilai 0; entri ganda untuk tanggal yang sama dijumlahkan;
 * data di luar `dates` diabaikan.
 */
export function buildRows(dates: ISODate[], meta: DailyMeta[], web: DailyWeb[]): DailyRow[] {
  const byDate = new Map<ISODate, DailyRow>();
  for (const date of dates) if (!byDate.has(date)) byDate.set(date, emptyRow(date));

  for (const m of meta) {
    const row = byDate.get(m.date);
    if (!row) continue;
    row.B += m.reach;
    row.C += m.impressions;
    row.D += m.linkClicks;
    row.F += m.result;
    row.O += m.resultValue;
    row.Q += m.spend;
  }
  for (const w of web) {
    const row = byDate.get(w.date);
    if (!row) continue;
    row.E += w.isiForm;
    row.G += w.transaksi;
    row.H += w.donaturBaru;
    row.P += w.raihanDonasi;
  }
  return dates.map((d) => ({ ...byDate.get(d)! }));
}
