import type { CellValue, SheetsGateway } from "./gateway";

function kolom(n: number): string {
  let s = "";
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

/** Satu tab bergaya tabel: baris 1 judul kolom, baris 2.. data. Tab dibuat saat penulisan pertama. */
export class TabStore {
  private akhir: string;

  constructor(
    private gw: SheetsGateway,
    private spreadsheetId: string,
    private tab: string,
    private header: string[],
  ) {
    this.akhir = kolom(header.length);
  }

  private async tabAda(): Promise<boolean> {
    return (await this.gw.listTabs(this.spreadsheetId)).some((t) => t.title === this.tab);
  }

  private async ensureTab(): Promise<void> {
    if (!(await this.tabAda())) {
      try {
        await this.gw.addTab(this.spreadsheetId, this.tab);
      } catch (err) {
        // Permintaan lain mungkin baru saja membuat tab ini.
        if (!(await this.tabAda())) throw err;
      }
    }
    // Header kosong ditulis; header lama yang lebih pendek (kolom baru di akhir) dilebarkan. Baris data tidak disentuh.
    const judul = (await this.gw.read(this.spreadsheetId, `${this.tab}!A1:${this.akhir}1`))[0] ?? [];
    if (String(judul[0] ?? "").trim() === "" || judul.length < this.header.length) {
      await this.gw.writeRanges(this.spreadsheetId, [
        { range: `${this.tab}!A1:${this.akhir}1`, values: [this.header] },
      ]);
    }
  }

  async rows(): Promise<CellValue[][]> {
    if (!(await this.tabAda())) return [];
    return this.gw.read(this.spreadsheetId, `${this.tab}!A2:${this.akhir}`);
  }

  async append(rows: CellValue[][]): Promise<void> {
    if (rows.length === 0) return;
    await this.ensureTab();
    await this.gw.appendRows(this.spreadsheetId, this.tab, rows);
  }

  /** index 0 = baris data pertama (baris 2). */
  async writeRow(index: number, row: CellValue[]): Promise<void> {
    const n = index + 2;
    await this.gw.writeRanges(this.spreadsheetId, [
      { range: `${this.tab}!A${n}:${this.akhir}${n}`, values: [row] },
    ]);
  }
}
