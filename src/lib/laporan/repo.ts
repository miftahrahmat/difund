import { randomUUID } from "node:crypto";
import { addDays, type ISODate } from "../dates";
import type { CellValue, SheetsGateway } from "../sheets/gateway";
import { isiBentukSchema } from "./schema";
import { bolehUbahStatus } from "./status";
import {
  LAPORAN_STATUS,
  type IsiLaporan,
  type Laporan,
  type LaporanStatus,
  type Pelaku,
} from "./types";

export const LAPORAN_TAB = "Laporan";
export const LAPORAN_HEADER = [
  "id",
  "program_id",
  "dari",
  "sampai",
  "judul",
  "status",
  "dibuat",
  "diubah",
  "isi_json",
];

const RENTANG = "Laporan!A2:I";
const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

export type FilterLaporan = {
  programId?: string;
  status?: LaporanStatus;
  dari?: ISODate;
  sampai?: ISODate;
};

export class LaporanTidakBoleh extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LaporanTidakBoleh";
  }
}

const str = (v: CellValue | undefined): string => (v === undefined ? "" : String(v)).trim();

function parseIsi(raw: string): IsiLaporan | null {
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  const r = isiBentukSchema.safeParse(v);
  return r.success ? r.data : null;
}

function parseRow(row: CellValue[]): Laporan | null {
  const id = str(row[0]);
  const dari = str(row[2]);
  const sampai = str(row[3]);
  const status = str(row[5]);
  if (!id || !TANGGAL.test(dari) || !TANGGAL.test(sampai)) return null;
  if (addDays(dari, 0) !== dari || addDays(sampai, 0) !== sampai || dari > sampai) return null;
  if (!(LAPORAN_STATUS as readonly string[]).includes(status)) return null;
  const isi = parseIsi(String(row[8] ?? ""));
  if (!isi) return null;
  return {
    id,
    programId: str(row[1]),
    dari,
    sampai,
    judul: String(row[4] ?? ""),
    status: status as LaporanStatus,
    dibuat: str(row[6]),
    diubah: str(row[7]),
    isi,
  };
}

function toRow(l: Laporan): CellValue[] {
  return [
    l.id,
    l.programId,
    l.dari,
    l.sampai,
    l.judul,
    l.status,
    l.dibuat,
    l.diubah,
    JSON.stringify(l.isi),
  ];
}

export class LaporanRepo {
  constructor(
    private gw: SheetsGateway,
    private spreadsheetId: string,
    private now: () => Date = () => new Date(),
    private newId: () => string = () => "lap_" + randomUUID().replace(/-/g, "").slice(0, 8),
  ) {}

  private async tabAda(): Promise<boolean> {
    return (await this.gw.listTabs(this.spreadsheetId)).some((t) => t.title === LAPORAN_TAB);
  }

  private async ensureTab(): Promise<void> {
    if (!(await this.tabAda())) {
      try {
        await this.gw.addTab(this.spreadsheetId, LAPORAN_TAB);
      } catch (err) {
        // Permintaan lain mungkin baru saja membuat tab ini.
        if (!(await this.tabAda())) throw err;
      }
    }
    const a1 = await this.gw.read(this.spreadsheetId, "Laporan!A1");
    if (str(a1[0]?.[0]) === "") {
      await this.gw.writeRanges(this.spreadsheetId, [
        { range: "Laporan!A1:I1", values: [LAPORAN_HEADER] },
      ]);
    }
  }

  private async bacaRows(): Promise<CellValue[][]> {
    if (!(await this.tabAda())) return [];
    return this.gw.read(this.spreadsheetId, RENTANG);
  }

  async list(f: FilterLaporan = {}): Promise<Laporan[]> {
    const rows = await this.bacaRows();
    return rows
      .map(parseRow)
      .filter((l): l is Laporan => l !== null)
      .filter(
        (l) =>
          (f.programId === undefined || l.programId === f.programId) &&
          (f.status === undefined || l.status === f.status) &&
          (f.dari === undefined || l.dari === f.dari) &&
          (f.sampai === undefined || l.sampai === f.sampai),
      )
      .sort((a, b) => (a.dibuat < b.dibuat ? 1 : a.dibuat > b.dibuat ? -1 : 0));
  }

  async get(id: string): Promise<Laporan | null> {
    const rows = await this.bacaRows();
    const row = rows.find((r) => str(r[0]) === id);
    return row ? parseRow(row) : null;
  }

  async create(input: {
    programId: string;
    dari: ISODate;
    sampai: ISODate;
    judul: string;
    status: "draf" | "siap dibahas";
    isi: IsiLaporan;
  }): Promise<Laporan> {
    await this.ensureTab();
    const waktu = this.now().toISOString();
    const lap: Laporan = {
      id: this.newId(),
      programId: input.programId,
      dari: input.dari,
      sampai: input.sampai,
      judul: input.judul,
      status: input.status,
      dibuat: waktu,
      diubah: waktu,
      isi: input.isi,
    };
    await this.gw.appendRows(this.spreadsheetId, LAPORAN_TAB, [toRow(lap)]);
    return lap;
  }

  async update(
    id: string,
    patch: { judul?: string; status?: LaporanStatus; isi?: IsiLaporan },
    oleh: Pelaku,
  ): Promise<Laporan | null> {
    const rows = await this.bacaRows();
    const idx = rows.findIndex((r) => str(r[0]) === id);
    if (idx === -1) return null;
    const cur = parseRow(rows[idx]);
    if (!cur) return null;

    if (cur.status === "sudah dibahas" && oleh === "agen") {
      throw new LaporanTidakBoleh("Laporan sudah dibahas, tidak bisa diubah agen");
    }
    if (patch.status !== undefined && !bolehUbahStatus(cur.status, patch.status, oleh)) {
      throw new LaporanTidakBoleh("Perubahan status tidak diizinkan");
    }

    const next: Laporan = {
      ...cur,
      judul: patch.judul ?? cur.judul,
      status: patch.status ?? cur.status,
      isi: patch.isi ?? cur.isi,
      diubah: this.now().toISOString(),
    };
    const n = idx + 2;
    await this.gw.writeRanges(this.spreadsheetId, [
      { range: `Laporan!A${n}:I${n}`, values: [toRow(next)] },
    ]);
    return next;
  }
}
