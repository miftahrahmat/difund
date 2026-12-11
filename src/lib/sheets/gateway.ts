import { google, type sheets_v4 } from "googleapis";
import { getGoogleAuth, withGoogleErrors } from "../google/client";
import { quoteTab } from "./a1";

export type CellValue = string | number;

export interface SheetsGateway {
  listTabs(spreadsheetId: string): Promise<{ title: string; sheetId: number }[]>;
  read(spreadsheetId: string, rangeA1: string): Promise<CellValue[][]>;
  /** Seperti read, tetapi sel berumus dikembalikan sebagai teks rumusnya (mis. "=SUM(B3:B32)"). */
  readFormulas(spreadsheetId: string, rangeA1: string): Promise<CellValue[][]>;
  /**
   * Tulis beberapa rentang sekaligus. Default RAW (teks "=..." tetap teks);
   * `{ formulas: true }` memakai USER_ENTERED agar rumus dihitung Google Sheets.
   */
  writeRanges(
    spreadsheetId: string,
    data: { range: string; values: CellValue[][] }[],
    opts?: { formulas?: boolean },
  ): Promise<void>;
  appendRows(spreadsheetId: string, tab: string, rows: CellValue[][]): Promise<void>;
  addTab(spreadsheetId: string, title: string): Promise<number>;
  duplicateTab(spreadsheetId: string, sourceSheetId: number, newTitle: string): Promise<number>;
  renameTab(spreadsheetId: string, sheetId: number, newTitle: string): Promise<void>;
  deleteTab(spreadsheetId: string, sheetId: number): Promise<void>;
  insertRowsCopyingAbove(
    spreadsheetId: string,
    sheetId: number,
    beforeRow1Based: number,
    count: number,
  ): Promise<void>;
  deleteRows(
    spreadsheetId: string,
    sheetId: number,
    startRow1Based: number,
    count: number,
  ): Promise<void>;
}

function requireSheetId(id: number | null | undefined): number {
  // sheetId 0 sah (tab pertama), jadi jangan pakai `?? 0` sebagai cadangan.
  if (typeof id !== "number") throw new Error("Google Sheets tidak mengembalikan ID tab baru");
  return id;
}

export async function createGoogleSheetsGateway(): Promise<SheetsGateway> {
  const auth = await getGoogleAuth();
  const api = google.sheets({ version: "v4", auth });

  async function batch(spreadsheetId: string, requests: sheets_v4.Schema$Request[]) {
    const res = await api.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests },
    });
    return res.data;
  }

  return withGoogleErrors<SheetsGateway>({
    async listTabs(spreadsheetId) {
      const res = await api.spreadsheets.get({
        spreadsheetId,
        fields: "sheets.properties(sheetId,title)",
      });
      return (res.data.sheets ?? []).map((s) => ({
        title: s.properties?.title ?? "",
        sheetId: s.properties?.sheetId ?? 0,
      }));
    },

    async read(spreadsheetId, rangeA1) {
      const res = await api.spreadsheets.values.get({
        spreadsheetId,
        range: rangeA1,
        valueRenderOption: "UNFORMATTED_VALUE",
      });
      return (res.data.values ?? []) as CellValue[][];
    },

    async readFormulas(spreadsheetId, rangeA1) {
      const res = await api.spreadsheets.values.get({
        spreadsheetId,
        range: rangeA1,
        valueRenderOption: "FORMULA",
      });
      return (res.data.values ?? []) as CellValue[][];
    },

    async writeRanges(spreadsheetId, data, opts) {
      if (data.length === 0) return;
      await api.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: { valueInputOption: opts?.formulas ? "USER_ENTERED" : "RAW", data },
      });
    },

    async appendRows(spreadsheetId, tab, rows) {
      if (rows.length === 0) return;
      await api.spreadsheets.values.append({
        spreadsheetId,
        range: quoteTab(tab),
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: rows },
      });
    },

    async addTab(spreadsheetId, title) {
      const data = await batch(spreadsheetId, [{ addSheet: { properties: { title } } }]);
      return requireSheetId(data.replies?.[0]?.addSheet?.properties?.sheetId);
    },

    async duplicateTab(spreadsheetId, sourceSheetId, newTitle) {
      const data = await batch(spreadsheetId, [
        { duplicateSheet: { sourceSheetId, newSheetName: newTitle } },
      ]);
      return requireSheetId(data.replies?.[0]?.duplicateSheet?.properties?.sheetId);
    },

    async renameTab(spreadsheetId, sheetId, newTitle) {
      await batch(spreadsheetId, [
        { updateSheetProperties: { properties: { sheetId, title: newTitle }, fields: "title" } },
      ]);
    },

    async deleteTab(spreadsheetId, sheetId) {
      await batch(spreadsheetId, [{ deleteSheet: { sheetId } }]);
    },

    async insertRowsCopyingAbove(spreadsheetId, sheetId, beforeRow1Based, count) {
      const start = beforeRow1Based - 1; // indeks 0-based baris pertama yang baru
      await batch(spreadsheetId, [
        {
          insertDimension: {
            range: { sheetId, dimension: "ROWS", startIndex: start, endIndex: start + count },
            inheritFromBefore: true,
          },
        },
        {
          copyPaste: {
            source: { sheetId, startRowIndex: start - 1, endRowIndex: start },
            destination: { sheetId, startRowIndex: start, endRowIndex: start + count },
            pasteType: "PASTE_NORMAL",
          },
        },
      ]);
    },

    async deleteRows(spreadsheetId, sheetId, startRow1Based, count) {
      const start = startRow1Based - 1;
      await batch(spreadsheetId, [
        {
          deleteDimension: {
            range: { sheetId, dimension: "ROWS", startIndex: start, endIndex: start + count },
          },
        },
      ]);
    },
  });
}
