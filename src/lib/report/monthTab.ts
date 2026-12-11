import {
  daysInMonth,
  groupByMonth,
  monthTabName,
  rowForDate,
  totalRow,
  type ISODate,
} from "../dates";
import { quoteTab } from "../sheets/a1";
import type { CellValue, SheetsGateway } from "../sheets/gateway";
import type { DailyRow } from "./rows";


/** Nama tab -> tanggal pertama bulan itu, atau null kalau bukan tab bulan. */
export function parseMonthTab(title: string): { date: ISODate; key: number } | null {
  const m = /^(\S+) (\d{4})$/.exec(title);
  if (!m) return null;
  const year = Number(m[2]);
  for (let month = 1; month <= 12; month++) {
    const date = `${m[2]}-${String(month).padStart(2, "0")}-01`;
    if (monthTabName(date) === title) return { date, key: year * 12 + month };
  }
  return null;
}

function colLetter(idx: number): string {
  let n = idx + 1;
  let out = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

const isFormula = (v: CellValue | undefined): boolean =>
  typeof v === "string" && v.startsWith("=");
const isBlank = (v: CellValue | undefined): boolean =>
  v === undefined || (typeof v === "string" && v.trim() === "");

/** Kata yang wajib termuat di judul kolom (baris 1) yang ditulis aplikasi. */
const HEADER_KEYWORDS: { col: number; kw: string }[] = [
  { col: 1, kw: "jangkauan" }, // B
  { col: 2, kw: "tayangan" }, // C
  { col: 3, kw: "klik" }, // D
  { col: 4, kw: "isi form" }, // E
  { col: 5, kw: "result" }, // F
  { col: 6, kw: "transaksi" }, // G
  { col: 7, kw: "donatur" }, // H
  { col: 14, kw: "raihan" }, // O
  { col: 15, kw: "raihan" }, // P
  { col: 16, kw: "biaya" }, // Q
];

/**
 * Pastikan tab bisa dipakai: judul kolom sesuai, baris TOTAL di tempatnya, dan semua sel terisi di
 * kolom I–N baris tanggal serta C–Q baris TOTAL berupa rumus. Tab berisi angka tetap
 * akan membawa angka bulan lalu ke tab baru, jadi aplikasi menolaknya.
 * (B di baris TOTAL dikecualikan: aplikasi menulis jangkauan bulanan di sana.)
 */
async function assertTabLayout(
  gw: SheetsGateway,
  spreadsheetId: string,
  tab: string,
  anyDateInMonth: ISODate,
): Promise<void> {
  const days = daysInMonth(anyDateInMonth);
  const total = totalRow(anyDateInMonth);
  const grid = await gw.readFormulas(spreadsheetId, `${quoteTab(tab)}!A1:Q${total}`);

  const header = grid[0] ?? [];
  for (const { col, kw } of HEADER_KEYWORDS) {
    const actual = String(header[col] ?? "").trim();
    if (!actual.toLowerCase().includes(kw)) {
      throw new Error(
        `Tab "${tab}" tidak sesuai format: judul kolom ${colLetter(col)} harus memuat "${kw}" (sekarang "${actual}")`,
      );
    }
  }

  const cell = grid[total - 1]?.[0];
  if (typeof cell !== "string" || cell.trim().toLowerCase() !== "total") {
    throw new Error(
      `Tab "${tab}" tidak sesuai format: baris TOTAL tidak ditemukan di baris ${total}`,
    );
  }

  const check = (row1: number, fromCol: number, toCol: number) => {
    const line = grid[row1 - 1] ?? [];
    for (let c = fromCol; c <= toCol; c++) {
      const v = line[c];
      if (!isBlank(v) && !isFormula(v)) {
        throw new Error(
          `Tab "${tab}" masih berisi angka tetap di sel ${colLetter(c)}${row1}. ` +
            `Ubah kolom I–N dan baris TOTAL menjadi rumus ` +
            `(lihat docs/setup.md bagian 3, "Ubah tab bulan terakhir menjadi rumus").`,
        );
      }
    }
  };
  for (let r = 3; r <= days + 2; r++) check(r, 8, 13); // I–N
  check(total, 2, 16); // C–Q
}

const TEMPLATE_HEADER: string[] = [
  "Tanggal",
  "Jangkauan",
  "Tayangan",
  "Link diklik",
  "Isi form",
  "Result",
  "Transaksi",
  "Donatur Baru",
  "Konversi (Tayang→Klik)",
  "Konversi (Klik→Form)",
  "Konversi (Form→Donasi)",
  "Cost per Klik",
  "Cost per Lead",
  "Cost per Donor",
  "Raihan Donasi (Meta)",
  "Raihan Donasi (website)",
  "Biaya Iklan",
];
const TEMPLATE_NOTE: string[] = [
  "",
  "Meta",
  "Meta",
  "Meta",
  "Metabase",
  "Meta",
  "Metabase",
  "Metabase",
  "Rumus",
  "Rumus",
  "Rumus",
  "Rumus",
  "Rumus",
  "Rumus",
  "Meta",
  "Metabase",
  "Meta",
];

/** Rumus kolom I–N untuk baris `r` (baris tanggal atau baris TOTAL). */
function ratioFormulas(r: number): string[] {
  return [
    `=IFERROR(D${r}/C${r},"")`, // I: Tayang→Klik
    `=IFERROR(E${r}/D${r},"")`, // J: Klik→Form
    `=IFERROR(G${r}/E${r},"")`, // K: Form→Donasi
    `=IFERROR(Q${r}/D${r},"")`, // L: Cost per Klik
    `=IFERROR(Q${r}/E${r},"")`, // M: Cost per Lead
    `=IFERROR(Q${r}/H${r},"")`, // N: Cost per Donor
  ];
}

/** Isi lengkap tab bulan baru (A1:Q{TOTAL}) bila spreadsheet belum punya tab bulan sama sekali. */
export function templateGrid(anyDateInMonth: ISODate): CellValue[][] {
  const n = daysInMonth(anyDateInMonth);
  const last = n + 2;
  const total = n + 3;
  const grid: CellValue[][] = [TEMPLATE_HEADER, TEMPLATE_NOTE];
  for (let d = 1; d <= n; d++) {
    const r = d + 2;
    grid.push([d, 0, 0, 0, 0, 0, 0, 0, ...ratioFormulas(r), 0, 0, 0]);
  }
  const sum = (col: string) => `=SUM(${col}3:${col}${last})`;
  grid.push([
    "TOTAL",
    0, // B: jangkauan bulanan, ditulis aplikasi
    ...["C", "D", "E", "F", "G", "H"].map(sum),
    ...ratioFormulas(total),
    ...["O", "P", "Q"].map(sum),
  ]);
  return grid;
}

export async function ensureMonthTab(
  gw: SheetsGateway,
  spreadsheetId: string,
  anyDateInMonth: ISODate,
): Promise<void> {
  const name = monthTabName(anyDateInMonth);
  const tabs = await gw.listTabs(spreadsheetId);
  if (tabs.some((t) => t.title === name)) return;

  let source: { title: string; sheetId: number; date: ISODate; key: number } | null = null;
  for (const t of tabs) {
    const parsed = parseMonthTab(t.title);
    if (parsed && (!source || parsed.key > source.key)) source = { ...t, ...parsed };
  }
  // Bangun tab di bawah judul sementara dan ganti nama ke judul final HANYA di akhir.
  // Kalau ada langkah yang gagal, tidak ada tab berjudul final yang setengah jadi
  // (yang nanti dianggap sudah ada dan menyisakan angka bulan lalu).
  const tempName = `${name} (menyiapkan)`;
  const stale = tabs.find((t) => t.title === tempName);

  if (!source) {
    // Belum ada tab bulan sama sekali: buat dari template bawaan.
    if (stale) await gw.deleteTab(spreadsheetId, stale.sheetId);
    const id = await gw.addTab(spreadsheetId, tempName);
    const grid = templateGrid(anyDateInMonth);
    await gw.writeRanges(
      spreadsheetId,
      [{ range: `${quoteTab(tempName)}!A1:Q${grid.length}`, values: grid }],
      { formulas: true },
    );
    await gw.renameTab(spreadsheetId, id, name);
    return;
  }

  await assertTabLayout(gw, spreadsheetId, source.title, source.date);

  if (stale) await gw.deleteTab(spreadsheetId, stale.sheetId);
  const newId = await gw.duplicateTab(spreadsheetId, source.sheetId, tempName);

  const have = daysInMonth(source.date);
  const want = daysInMonth(anyDateInMonth);
  const lastDateRow = have + 2;
  // Rumus TOTAL (mis. =SUM(B3:B32)) di Google Sheets hanya ikut melebar/menyempit
  // kalau baris disisipkan/dihapus DI DALAM rentangnya. Karena itu baris tambahan
  // disisipkan sebelum baris tanggal terakhir (menyalin baris di atasnya), dan
  // baris yang berlebih dihapus dari baris tanggal terakhir, bukan dari baris TOTAL.
  if (want > have) {
    await gw.insertRowsCopyingAbove(spreadsheetId, newId, lastDateRow, want - have);
  } else if (want < have) {
    const k = have - want;
    await gw.deleteRows(spreadsheetId, newId, lastDateRow - k + 1, k);
  }

  const q = quoteTab(tempName);
  const zeros = (cols: number): CellValue[][] =>
    Array.from({ length: want }, () => Array<CellValue>(cols).fill(0));
  await gw.writeRanges(spreadsheetId, [
    {
      range: `${q}!A3:A${want + 2}`,
      values: Array.from({ length: want }, (_, i) => [i + 1]),
    },
    { range: `${q}!B3:H${want + 2}`, values: zeros(7) },
    { range: `${q}!O3:Q${want + 2}`, values: zeros(3) },
    { range: `${q}!B${want + 3}`, values: [[0]] },
  ]);
  await gw.renameTab(spreadsheetId, newId, name);
}

const EPS = 1e-9;

function num(v: CellValue | undefined): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function values(row: DailyRow): { col: number; v: number }[] {
  // indeks kolom 0-based: B=1..H=7, O=14..Q=16
  return [
    { col: 1, v: row.B },
    { col: 2, v: row.C },
    { col: 3, v: row.D },
    { col: 4, v: row.E },
    { col: 5, v: row.F },
    { col: 6, v: row.G },
    { col: 7, v: row.H },
    { col: 14, v: row.O },
    { col: 15, v: row.P },
    { col: 16, v: row.Q },
  ];
}

function groupRows(rows: DailyRow[]): Map<string, DailyRow[]> {
  const byTab = groupByMonth(rows.map((r) => r.date));
  const out = new Map<string, DailyRow[]>();
  for (const r of rows) {
    const tab = monthTabName(r.date);
    if (!byTab.has(tab)) continue;
    const list = out.get(tab);
    if (list) list.push(r);
    else out.set(tab, [r]);
  }
  return out;
}

/** Jumlah sel (B–H, O–Q) yang nilainya akan berubah. Hanya membaca; tidak membuat tab. */
export async function diffCount(
  gw: SheetsGateway,
  spreadsheetId: string,
  rows: DailyRow[],
): Promise<number> {
  const existing = new Set((await gw.listTabs(spreadsheetId)).map((t) => t.title));
  let changed = 0;
  for (const [tab, tabRows] of groupRows(rows)) {
    let grid: CellValue[][] = [];
    if (existing.has(tab)) {
      grid = await gw.read(
        spreadsheetId,
        `${quoteTab(tab)}!A1:Q${totalRow(tabRows[0].date)}`,
      );
    }
    for (const row of tabRows) {
      const line = grid[rowForDate(row.date) - 1] ?? [];
      for (const { col, v } of values(row)) {
        if (Math.abs(num(line[col]) - v) > EPS) changed++;
      }
    }
  }
  return changed;
}

export async function writeRows(
  gw: SheetsGateway,
  spreadsheetId: string,
  rows: DailyRow[],
  monthlyReach?: Map<string, number>,
): Promise<void> {
  const groups = groupRows(rows);
  if (groups.size === 0) return;

  // Lindungi tab yang sudah ada sebelum ada yang dibuat atau ditulis.
  const existing = new Set((await gw.listTabs(spreadsheetId)).map((t) => t.title));
  for (const [tab, tabRows] of groups) {
    if (existing.has(tab)) await assertTabLayout(gw, spreadsheetId, tab, tabRows[0].date);
  }
  for (const tabRows of groups.values()) {
    await ensureMonthTab(gw, spreadsheetId, tabRows[0].date);
  }

  const data: { range: string; values: CellValue[][] }[] = [];
  for (const [tab, tabRows] of groups) {
    const q = quoteTab(tab);
    for (const row of tabRows) {
      const r = rowForDate(row.date);
      data.push({
        range: `${q}!B${r}:H${r}`,
        values: [[row.B, row.C, row.D, row.E, row.F, row.G, row.H]],
      });
      data.push({ range: `${q}!O${r}:Q${r}`, values: [[row.O, row.P, row.Q]] });
    }
    const reach = monthlyReach?.get(tab);
    if (reach !== undefined) {
      data.push({ range: `${q}!B${totalRow(tabRows[0].date)}`, values: [[reach]] });
    }
  }
  await gw.writeRanges(spreadsheetId, data);
}
