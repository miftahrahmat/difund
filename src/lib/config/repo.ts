import type { CellValue, SheetsGateway } from "../sheets/gateway";
import { isValidDate, parseRupiah } from "./forms";
import type { ISODate } from "../dates";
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
  "nama_mitra",
  "logo_file_id",
  "budget_iklan",
  "tanggal_mulai_iklan",
  "folder_konten_id",
  "meta_page_id",
  "meta_ig_user_id",
  "url_tujuan",
  "agen_ubah_langsung",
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

function parseBudget(v: CellValue | undefined): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
  const r = parseRupiah(str(v));
  return typeof r === "number" ? r : null;
}

/** Hanya YYYY-MM-DD yang sah; angka serial sheet atau teks lain dianggap kosong. */
function tanggalIso(s: string): ISODate | "" {
  return isValidDate(s) ? (s as ISODate) : "";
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
    namaMitra: str(row[8]),
    logoFileId: str(row[9]),
    budgetIklan: parseBudget(row[10]),
    tanggalMulaiIklan: tanggalIso(str(row[11])),
    folderKontenId: str(row[12]),
    metaPageId: str(row[13]),
    metaIgUserId: str(row[14]),
    urlTujuan: str(row[15]),
    agenUbahLangsung: parseAktif(row[16]),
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
    p.namaMitra,
    p.logoFileId,
    p.budgetIklan ?? "",
    p.tanggalMulaiIklan,
    p.folderKontenId,
    p.metaPageId,
    p.metaIgUserId,
    p.urlTujuan,
    p.agenUbahLangsung ? "TRUE" : "FALSE",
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
      const range = `${title}!A1:${String.fromCharCode(64 + header.length)}1`;
      if (existing.has(title)) {
        // Tab lama dengan header lebih pendek dilebarkan; baris data tidak disentuh.
        const current = await this.gw.read(this.configSpreadsheetId, range);
        if ((current[0]?.length ?? 0) < header.length) {
          await this.gw.writeRanges(this.configSpreadsheetId, [{ range, values: [header] }]);
        }
        continue;
      }
      await this.gw.addTab(this.configSpreadsheetId, title);
      await this.gw.writeRanges(this.configSpreadsheetId, [{ range, values: [header] }]);
    }
  }

  async listPrograms(): Promise<Program[]> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Program!A2:Q");
    return rows.map(parseProgram).filter((p): p is Program => p !== null);
  }

  async getProgram(id: string): Promise<Program | null> {
    return (await this.listPrograms()).find((p) => p.id === id) ?? null;
  }

  /** ID file logo dari baris mentah, tanpa menunggu baris lolos validasi. */
  async getLogoFileId(id: string): Promise<string> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Program!A2:Q");
    const row = rows.find((r) => str(r[0]) === id);
    return row ? str(row[9]) : "";
  }

  /** Semua ID di kolom A tab Program, termasuk baris yang tidak lolos validasi. */
  async programIds(): Promise<string[]> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Program!A2:A");
    return rows.map((r) => str(r[0])).filter((id) => id !== "");
  }

  async upsertProgram(p: Program): Promise<void> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Program!A2:Q");
    const idx = rows.findIndex((r) => str(r[0]) === p.id);
    if (idx === -1) {
      await this.gw.appendRows(this.configSpreadsheetId, "Program", [programToRow(p)]);
      return;
    }
    const n = idx + 2;
    await this.gw.writeRanges(this.configSpreadsheetId, [
      { range: `Program!A${n}:Q${n}`, values: [programToRow(p)] },
    ]);
  }

  async listKampanye(programId?: string): Promise<Kampanye[]> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Kampanye!A2:C");
    return rows
      .map((r) => ({ programId: str(r[0]), metaCampaignId: str(r[1]), nama: str(r[2]) }))
      .filter((k) => k.programId && (programId === undefined || k.programId === programId));
  }

  /**
   * Mengganti daftar kampanye satu program. Seluruh rentang Kampanye ditulis
   * ulang dalam SATU panggilan values.batchUpdate (atomik): bila gagal, pemetaan
   * lama tetap utuh. Baris program lain dipertahankan, baris kosong dirapikan,
   * dan sisa baris lama di bawahnya dikosongkan.
   */
  async setKampanye(programId: string, items: Kampanye[]): Promise<void> {
    const rows = await this.gw.read(this.configSpreadsheetId, "Kampanye!A2:C");
    const kept: CellValue[][] = rows
      .filter((r) => str(r[0]) !== "" && str(r[0]) !== programId)
      .map((r) => [r[0] ?? "", r[1] ?? "", r[2] ?? ""]);
    const next = [...kept, ...items.map((k) => [programId, k.metaCampaignId, k.nama])];
    const height = Math.max(rows.length, next.length);
    if (height === 0) return;
    while (next.length < height) next.push(["", "", ""]);
    await this.gw.writeRanges(this.configSpreadsheetId, [
      { range: `Kampanye!A2:C${height + 1}`, values: next },
    ]);
  }

  /** Kampanye yang dibuat Difund masuk daftar program; idempoten (ID yang sudah ada tidak ditambah lagi). */
  async tambahKampanye(programId: string, k: { metaCampaignId: string; nama: string }): Promise<void> {
    const ada = await this.listKampanye(programId);
    if (ada.some((x) => x.metaCampaignId === k.metaCampaignId)) return;
    await this.setKampanye(programId, [...ada, { programId, ...k }]);
  }

  /** Hapus satu kampanye dari daftar program; tidak menulis bila ID itu tidak ada. */
  async hapusKampanye(programId: string, metaCampaignId: string): Promise<void> {
    const ada = await this.listKampanye(programId);
    const sisa = ada.filter((x) => x.metaCampaignId !== metaCampaignId);
    if (sisa.length === ada.length) return;
    await this.setKampanye(programId, sisa);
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
