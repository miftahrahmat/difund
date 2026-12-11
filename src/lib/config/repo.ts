import type { CellValue, SheetsGateway } from "../sheets/gateway";
import type { Kampanye, LogEntry, Program } from "./types";

const PROGRAM_HEADER = [
  "id",
  "nama",
  "spreadsheet_id",
  "meta_ad_account_id",
  "meta_result_action_type",
  "metabase_card_ids",
  "metabase_program_param",
  "aktif",
];
const KAMPANYE_HEADER = ["program_id", "meta_campaign_id", "nama"];
const LOG_HEADER = [
  "waktu",
  "jenis",
  "program_id",
  "tanggal_mulai",
  "tanggal_selesai",
  "status",
  "pesan",
];

const HEADERS: Record<string, string[]> = {
  Program: PROGRAM_HEADER,
  Kampanye: KAMPANYE_HEADER,
  Log: LOG_HEADER,
};

const str = (v: CellValue | undefined): string => (v === undefined ? "" : String(v)).trim();

function parseCardIds(raw: string): number[] | null {
  const parts = raw.split(",").map((s) => s.trim());
  if (parts.length === 0 || parts.some((p) => !/^\d+$/.test(p))) return null;
  return parts.map(Number);
}

function parseAktif(v: CellValue | undefined): boolean {
  const s = str(v).toLowerCase();
  return s === "true" || s === "1" || s === "ya";
}

function parseProgram(row: CellValue[]): Program | null {
  const id = str(row[0]);
  if (!id) return null;
  const cardIds = parseCardIds(str(row[5]));
  if (!cardIds) return null;
  return {
    id,
    nama: str(row[1]),
    spreadsheetId: str(row[2]),
    metaAdAccountId: str(row[3]).replace(/^act_/, ""),
    metaResultActionType: str(row[4]),
    metabaseCardIds: cardIds,
    metabaseProgramParam: str(row[6]),
    aktif: parseAktif(row[7]),
  };
}

function programToRow(p: Program): CellValue[] {
  return [
    p.id,
    p.nama,
    p.spreadsheetId,
    p.metaAdAccountId.replace(/^act_/, ""),
    p.metaResultActionType,
    p.metabaseCardIds.join(","),
    p.metabaseProgramParam,
    p.aktif ? "TRUE" : "FALSE",
  ];
}

export class ConfigRepo {
  constructor(
    private gw: SheetsGateway,
    private configSpreadsheetId: string,
  ) {}

  async ensureTabs(): Promise<void> {
    const existing = new Set((await this.gw.listTabs(this.configSpreadsheetId)).map((t) => t.title));
    for (const [title, header] of Object.entries(HEADERS)) {
      if (existing.has(title)) continue;
      await this.gw.addTab(this.configSpreadsheetId, title);
      await this.gw.writeRanges(this.configSpreadsheetId, [
        { range: `${title}!A1:${String.fromCharCode(64 + header.length)}1`, values: [header] },
      ]);
    }
  }

  async listPrograms(): Promise<Program[]> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Program!A2:H");
    return rows.map(parseProgram).filter((p): p is Program => p !== null);
  }

  /** Semua ID di kolom A tab Program, termasuk baris yang tidak lolos validasi. */
  async programIds(): Promise<string[]> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Program!A2:A");
    return rows.map((r) => str(r[0])).filter((id) => id !== "");
  }

  async upsertProgram(p: Program): Promise<void> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Program!A2:H");
    const idx = rows.findIndex((r) => str(r[0]) === p.id);
    if (idx === -1) {
      await this.gw.appendRows(this.configSpreadsheetId, "Program", [programToRow(p)]);
      return;
    }
    const n = idx + 2;
    await this.gw.writeRanges(this.configSpreadsheetId, [
      { range: `Program!A${n}:H${n}`, values: [programToRow(p)] },
    ]);
  }

  async listKampanye(programId?: string): Promise<Kampanye[]> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Kampanye!A2:C");
    return rows
      .map((r) => ({ programId: str(r[0]), metaCampaignId: str(r[1]), nama: str(r[2]) }))
      .filter((k) => k.programId && (programId === undefined || k.programId === programId));
  }

  async setKampanye(programId: string, items: Kampanye[]): Promise<void> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Kampanye!A2:C");
    const toDelete: number[] = [];
    rows.forEach((r, i) => {
      if (str(r[0]) === programId) toDelete.push(i + 2);
    });
    if (toDelete.length > 0) {
      const tab = (await this.gw.listTabs(this.configSpreadsheetId)).find(
        (t) => t.title === "Kampanye",
      );
      if (!tab) throw new Error("Tab Kampanye tidak ditemukan");
      // Hapus dari bawah agar nomor baris di atasnya tidak bergeser.
      for (const row of toDelete.reverse()) {
        await this.gw.deleteRows(this.configSpreadsheetId, tab.sheetId, row, 1);
      }
    }
    if (items.length > 0) {
      await this.gw.appendRows(
        this.configSpreadsheetId,
        "Kampanye",
        items.map((k) => [programId, k.metaCampaignId, k.nama]),
      );
    }
  }

  async appendLog(entries: LogEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await this.gw.appendRows(
      this.configSpreadsheetId,
      "Log",
      entries.map((e) => [
        e.waktu,
        e.jenis,
        e.programId,
        e.tanggalMulai,
        e.tanggalSelesai,
        e.status,
        e.pesan,
      ]),
    );
  }

  async recentLogs(limit: number): Promise<LogEntry[]> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Log!A2:G");
    return rows
      .filter((r) => str(r[0]) !== "")
      .map(
        (r): LogEntry => ({
          waktu: str(r[0]),
          jenis: str(r[1]) as LogEntry["jenis"],
          programId: str(r[2]),
          tanggalMulai: str(r[3]),
          tanggalSelesai: str(r[4]),
          status: str(r[5]) as LogEntry["status"],
          pesan: String(r[6] ?? ""),
        }),
      )
      .reverse()
      .slice(0, limit);
  }
}
