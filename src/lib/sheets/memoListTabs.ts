import type { SheetsGateway } from "./gateway";

type DaftarTab = { title: string; sheetId: number }[];

/**
 * Bungkus gateway yang mengingat hasil `listTabs` per spreadsheet selama umur gateway ini
 * (satu permintaan), supaya beberapa repo di spreadsheet yang sama cukup satu panggilan API.
 * Cache spreadsheet itu dibuang setiap kali susunan tab berubah (addTab, duplicateTab, renameTab,
 * deleteTab), berhasil atau gagal, sehingga `ensureTab` yang membaca ulang setelah addTab gagal
 * tetap mendapat data segar. Promise yang ditolak tidak disimpan.
 */
export function memoListTabs(gw: SheetsGateway): SheetsGateway {
  const cache = new Map<string, Promise<DaftarTab>>();

  async function ubahTab<T>(spreadsheetId: string, kerja: () => Promise<T>): Promise<T> {
    try {
      return await kerja();
    } finally {
      cache.delete(spreadsheetId);
    }
  }

  return {
    listTabs(spreadsheetId) {
      let p = cache.get(spreadsheetId);
      if (!p) {
        const baru = gw.listTabs(spreadsheetId);
        p = baru;
        cache.set(spreadsheetId, baru);
        baru.catch(() => {
          if (cache.get(spreadsheetId) === baru) cache.delete(spreadsheetId);
        });
      }
      // Salinan supaya pemanggil tidak bisa mengubah isi cache.
      return p.then((tabs) => tabs.map((t) => ({ ...t })));
    },
    read: (spreadsheetId, rangeA1) => gw.read(spreadsheetId, rangeA1),
    readFormulas: (spreadsheetId, rangeA1) => gw.readFormulas(spreadsheetId, rangeA1),
    writeRanges: (spreadsheetId, data, opts) => gw.writeRanges(spreadsheetId, data, opts),
    appendRows: (spreadsheetId, tab, rows) => gw.appendRows(spreadsheetId, tab, rows),
    addTab: (spreadsheetId, title) => ubahTab(spreadsheetId, () => gw.addTab(spreadsheetId, title)),
    duplicateTab: (spreadsheetId, sourceSheetId, newTitle) =>
      ubahTab(spreadsheetId, () => gw.duplicateTab(spreadsheetId, sourceSheetId, newTitle)),
    renameTab: (spreadsheetId, sheetId, newTitle) =>
      ubahTab(spreadsheetId, () => gw.renameTab(spreadsheetId, sheetId, newTitle)),
    deleteTab: (spreadsheetId, sheetId) => ubahTab(spreadsheetId, () => gw.deleteTab(spreadsheetId, sheetId)),
    insertRowsCopyingAbove: (spreadsheetId, sheetId, beforeRow1Based, count) =>
      gw.insertRowsCopyingAbove(spreadsheetId, sheetId, beforeRow1Based, count),
    deleteRows: (spreadsheetId, sheetId, startRow1Based, count) =>
      gw.deleteRows(spreadsheetId, sheetId, startRow1Based, count),
  };
}
