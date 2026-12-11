import { daysInMonth, totalRow, type ISODate } from "../dates";
import { quoteTab } from "../sheets/a1";
import type { CellValue, SheetsGateway } from "../sheets/gateway";
import { parseMonthTab } from "./monthTab";

/** Angka sumber satu tanggal dari tab bulan (kolom B–H dan O–Q). */
export type DayData = {
  date: ISODate;
  day: number;
  jangkauan: number; // B
  tayangan: number; // C
  klik: number; // D
  isiForm: number; // E
  result: number; // F
  transaksi: number; // G
  donaturBaru: number; // H
  raihanMeta: number; // O
  raihanWeb: number; // P
  biaya: number; // Q
};

export type Sums = Omit<DayData, "date" | "day" | "jangkauan">;

export type MonthData = {
  tab: string;
  month: ISODate; // tanggal 1 bulan itu
  days: DayData[];
  sums: Sums;
  /** Jangkauan bulanan dari Meta (sel B baris TOTAL). Jangkauan harian tidak boleh dijumlahkan. */
  jangkauanBulanan: number;
};

export type MonthTab = { title: string; month: ISODate };

const ZERO_SUMS: Sums = {
  tayangan: 0,
  klik: 0,
  isiForm: 0,
  result: 0,
  transaksi: 0,
  donaturBaru: 0,
  raihanMeta: 0,
  raihanWeb: 0,
  biaya: 0,
};

function num(v: CellValue | undefined): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** Tab bulan yang ada di spreadsheet, terbaru dulu. */
export function monthTabs(tabs: { title: string }[]): MonthTab[] {
  const out: (MonthTab & { key: number })[] = [];
  for (const t of tabs) {
    const p = parseMonthTab(t.title);
    if (p) out.push({ title: t.title, month: p.date, key: p.key });
  }
  return out.sort((a, b) => b.key - a.key).map(({ title, month }) => ({ title, month }));
}

export function sumDays(days: DayData[]): Sums {
  const s = { ...ZERO_SUMS };
  for (const d of days) {
    s.tayangan += d.tayangan;
    s.klik += d.klik;
    s.isiForm += d.isiForm;
    s.result += d.result;
    s.transaksi += d.transaksi;
    s.donaturBaru += d.donaturBaru;
    s.raihanMeta += d.raihanMeta;
    s.raihanWeb += d.raihanWeb;
    s.biaya += d.biaya;
  }
  return s;
}

/**
 * Baca angka harian satu tab bulan. Rasio (kolom I–N) dihitung ulang di tampilan dari
 * angka sumber, jadi tampilan tidak bergantung pada rumus di sheet.
 */
export async function readMonth(
  gw: SheetsGateway,
  spreadsheetId: string,
  tab: MonthTab,
): Promise<MonthData> {
  const n = daysInMonth(tab.month);
  const total = totalRow(tab.month);
  const grid = await gw.read(spreadsheetId, `${quoteTab(tab.title)}!A1:Q${total}`);
  const prefix = tab.month.slice(0, 8);
  const days: DayData[] = [];
  for (let d = 1; d <= n; d++) {
    const r = grid[d + 1] ?? [];
    days.push({
      date: `${prefix}${String(d).padStart(2, "0")}`,
      day: d,
      jangkauan: num(r[1]),
      tayangan: num(r[2]),
      klik: num(r[3]),
      isiForm: num(r[4]),
      result: num(r[5]),
      transaksi: num(r[6]),
      donaturBaru: num(r[7]),
      raihanMeta: num(r[14]),
      raihanWeb: num(r[15]),
      biaya: num(r[16]),
    });
  }
  return {
    tab: tab.title,
    month: tab.month,
    days,
    sums: sumDays(days),
    jangkauanBulanan: num(grid[total - 1]?.[1]),
  };
}
