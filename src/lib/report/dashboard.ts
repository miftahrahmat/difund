import type { Program } from "../config/types";
import { monthTabName, type ISODate } from "../dates";
import { safeMessage } from "../safeMessage";
import type { SheetsGateway } from "../sheets/gateway";
import { monthTabs, readMonth, sumDays, type DayData, type MonthData, type MonthTab, type Sums } from "./readMonth";

export type ProgramMonth = {
  program: Program;
  tabs: MonthTab[];
  month: MonthData | null;
  error?: string;
};

/**
 * Data satu program untuk satu bulan. `month` = tanggal 1 bulan yang diminta,
 * atau null untuk tab bulan terbaru. Kegagalan dikembalikan sebagai `error`,
 * bukan dilempar, agar satu program bermasalah tidak menjatuhkan halaman.
 */
export async function loadProgramMonth(
  gw: SheetsGateway,
  program: Program,
  month: ISODate | null,
): Promise<ProgramMonth> {
  try {
    const tabs = monthTabs(await gw.listTabs(program.spreadsheetId));
    const pick = month ? tabs.find((t) => t.title === monthTabName(month)) : tabs[0];
    if (!pick) return { program, tabs, month: null };
    return { program, tabs, month: await readMonth(gw, program.spreadsheetId, pick) };
  } catch (e) {
    return { program, tabs: [], month: null, error: safeMessage(e) };
  }
}

/** Gabungan harian semua program untuk satu bulan (jangkauan tidak dijumlahkan). */
export function combineDays(items: MonthData[]): { days: DayData[]; sums: Sums } {
  const byDay = new Map<number, DayData>();
  for (const m of items) {
    for (const d of m.days) {
      const cur = byDay.get(d.day);
      if (!cur) {
        byDay.set(d.day, { ...d, jangkauan: 0 });
        continue;
      }
      cur.tayangan += d.tayangan;
      cur.klik += d.klik;
      cur.isiForm += d.isiForm;
      cur.result += d.result;
      cur.transaksi += d.transaksi;
      cur.donaturBaru += d.donaturBaru;
      cur.raihanMeta += d.raihanMeta;
      cur.raihanWeb += d.raihanWeb;
      cur.biaya += d.biaya;
    }
  }
  const days = [...byDay.values()].sort((a, b) => a.day - b.day);
  return { days, sums: sumDays(days) };
}
