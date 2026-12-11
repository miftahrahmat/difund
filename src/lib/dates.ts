export type ISODate = string; // YYYY-MM-DD

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000; // Indonesia (WIB) tanpa DST
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 93;

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function parse(date: ISODate): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Tanggal tidak valid: ${date}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function toISO(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10);
}

function toUtcMs(date: ISODate): number {
  const { y, m, d } = parse(date);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: ISODate, n: number): ISODate {
  return toISO(toUtcMs(date) + n * DAY_MS);
}

export function yesterdayJakarta(now: Date = new Date()): ISODate {
  const todayWib = toISO(now.getTime() + WIB_OFFSET_MS);
  return toISO(toUtcMs(todayWib) - DAY_MS);
}

export function eachDate(since: ISODate, until: ISODate): ISODate[] {
  const start = toUtcMs(since);
  const end = toUtcMs(until);
  if (start > end) throw new Error(`Tanggal awal ${since} setelah tanggal akhir ${until}`);
  const count = Math.round((end - start) / DAY_MS) + 1;
  if (count > MAX_RANGE_DAYS) {
    throw new Error(`Rentang ${count} hari melebihi batas ${MAX_RANGE_DAYS} hari`);
  }
  return Array.from({ length: count }, (_, i) => toISO(start + i * DAY_MS));
}

export function monthTabName(date: ISODate): string {
  const { y, m } = parse(date);
  return `${BULAN[m - 1]} ${y}`;
}

export function daysInMonth(date: ISODate): number {
  const { y, m } = parse(date);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function rowForDate(date: ISODate): number {
  return parse(date).d + 2;
}

export function totalRow(date: ISODate): number {
  return daysInMonth(date) + 3;
}

export function groupByMonth(dates: ISODate[]): Map<string, ISODate[]> {
  const groups = new Map<string, ISODate[]>();
  for (const date of dates) {
    const tab = monthTabName(date);
    const list = groups.get(tab);
    if (list) list.push(date);
    else groups.set(tab, [date]);
  }
  return groups;
}
