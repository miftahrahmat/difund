import type { CellValue, SheetsGateway } from "./gateway";

type Tab = { title: string; sheetId: number; rows: CellValue[][] };

const A1 = /^(?:'((?:[^']|'')+)'|([^!']+))!([A-Za-z]+)(\d*)(?::([A-Za-z]+)(\d*))?$/;

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function isEmpty(v: CellValue | undefined): boolean {
  return v === undefined || v === "";
}

function trimRow(row: CellValue[]): CellValue[] {
  let end = row.length;
  while (end > 0 && isEmpty(row[end - 1])) end--;
  return row.slice(0, end);
}

function parseRange(range: string) {
  const m = A1.exec(range);
  if (!m) throw new Error(`Rentang A1 tidak valid: ${range}`);
  const title = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2];
  const c1 = colIndex(m[3]);
  const r1 = m[4] ? Number(m[4]) : 1;
  const c2 = m[5] ? colIndex(m[5]) : c1;
  const r2 = m[6] ? Number(m[6]) : m[5] ? undefined : r1;
  return { title, c1, r1, c2, r2 };
}

export class FakeSheetsGateway implements SheetsGateway {
  private books = new Map<string, Tab[]>();
  private nextId = 1;

  private tabs(spreadsheetId: string): Tab[] {
    let t = this.books.get(spreadsheetId);
    if (!t) {
      t = [];
      this.books.set(spreadsheetId, t);
    }
    return t;
  }

  private byTitle(spreadsheetId: string, title: string): Tab {
    const tab = this.tabs(spreadsheetId).find((t) => t.title === title);
    if (!tab) throw new Error(`Tab tidak ditemukan: ${title}`);
    return tab;
  }

  private byId(spreadsheetId: string, sheetId: number): Tab {
    const tab = this.tabs(spreadsheetId).find((t) => t.sheetId === sheetId);
    if (!tab) throw new Error(`Sheet tidak ditemukan: ${sheetId}`);
    return tab;
  }

  /** Pembantu tes: buat/ganti tab dengan isi tertentu. */
  seedTab(spreadsheetId: string, title: string, rows: CellValue[][]): number {
    const tabs = this.tabs(spreadsheetId);
    const copy = rows.map((r) => [...r]);
    const existing = tabs.find((t) => t.title === title);
    if (existing) {
      existing.rows = copy;
      return existing.sheetId;
    }
    const sheetId = this.nextId++;
    tabs.push({ title, sheetId, rows: copy });
    return sheetId;
  }

  /** Pembantu tes: salinan isi tab apa adanya. */
  snapshot(spreadsheetId: string, title: string): CellValue[][] {
    return this.byTitle(spreadsheetId, title).rows.map((r) => [...r]);
  }

  async listTabs(spreadsheetId: string) {
    return this.tabs(spreadsheetId).map((t) => ({ title: t.title, sheetId: t.sheetId }));
  }

  async read(spreadsheetId: string, rangeA1: string): Promise<CellValue[][]> {
    const { title, c1, r1, c2, r2 } = parseRange(rangeA1);
    const tab = this.byTitle(spreadsheetId, title);
    const last = r2 ?? tab.rows.length;
    const out: CellValue[][] = [];
    for (let r = r1; r <= Math.min(last, tab.rows.length); r++) {
      const row = tab.rows[r - 1] ?? [];
      const cells: CellValue[] = [];
      for (let c = c1; c <= c2; c++) cells.push(row[c] ?? "");
      out.push(trimRow(cells));
    }
    while (out.length > 0 && out[out.length - 1].length === 0) out.pop();
    return out;
  }

  /** Fake menyimpan isi sel apa adanya, jadi rumus memang tersimpan sebagai teks "=...". */
  async readFormulas(spreadsheetId: string, rangeA1: string): Promise<CellValue[][]> {
    return this.read(spreadsheetId, rangeA1);
  }

  async writeRanges(
    spreadsheetId: string,
    data: { range: string; values: CellValue[][] }[],
    _opts?: { formulas?: boolean },
  ): Promise<void> {
    void _opts;
    for (const { range, values } of data) {
      const { title, c1, r1 } = parseRange(range);
      const tab = this.byTitle(spreadsheetId, title);
      values.forEach((vals, i) => {
        const idx = r1 - 1 + i;
        while (tab.rows.length <= idx) tab.rows.push([]);
        const row = tab.rows[idx];
        vals.forEach((v, j) => {
          while (row.length < c1 + j) row.push("");
          row[c1 + j] = v;
        });
      });
    }
  }

  async appendRows(spreadsheetId: string, tab: string, rows: CellValue[][]): Promise<void> {
    const t = this.byTitle(spreadsheetId, tab);
    let last = t.rows.length;
    while (last > 0 && trimRow(t.rows[last - 1]).length === 0) last--;
    t.rows.length = last;
    for (const r of rows) t.rows.push([...r]);
  }

  async addTab(spreadsheetId: string, title: string): Promise<number> {
    if (this.tabs(spreadsheetId).some((t) => t.title === title)) {
      throw new Error(`Tab sudah ada: ${title}`);
    }
    return this.seedTab(spreadsheetId, title, []);
  }

  async duplicateTab(
    spreadsheetId: string,
    sourceSheetId: number,
    newTitle: string,
  ): Promise<number> {
    const src = this.byId(spreadsheetId, sourceSheetId);
    if (this.tabs(spreadsheetId).some((t) => t.title === newTitle)) {
      throw new Error(`Tab sudah ada: ${newTitle}`);
    }
    return this.seedTab(spreadsheetId, newTitle, src.rows);
  }

  async renameTab(spreadsheetId: string, sheetId: number, newTitle: string): Promise<void> {
    const tab = this.byId(spreadsheetId, sheetId);
    if (this.tabs(spreadsheetId).some((t) => t.title === newTitle)) {
      throw new Error(`Tab sudah ada: ${newTitle}`);
    }
    tab.title = newTitle;
  }

  async deleteTab(spreadsheetId: string, sheetId: number): Promise<void> {
    const tabs = this.tabs(spreadsheetId);
    const i = tabs.findIndex((t) => t.sheetId === sheetId);
    if (i < 0) throw new Error(`Sheet tidak ditemukan: ${sheetId}`);
    tabs.splice(i, 1);
  }

  async insertRowsCopyingAbove(
    spreadsheetId: string,
    sheetId: number,
    beforeRow1Based: number,
    count: number,
  ): Promise<void> {
    const tab = this.byId(spreadsheetId, sheetId);
    const idx = beforeRow1Based - 1;
    while (tab.rows.length < idx) tab.rows.push([]);
    const above = idx > 0 ? tab.rows[idx - 1] : [];
    const copies = Array.from({ length: count }, () => [...above]);
    tab.rows.splice(idx, 0, ...copies);
  }

  async deleteRows(
    spreadsheetId: string,
    sheetId: number,
    startRow1Based: number,
    count: number,
  ): Promise<void> {
    this.byId(spreadsheetId, sheetId).rows.splice(startRow1Based - 1, count);
  }
}
