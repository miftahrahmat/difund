import { randomUUID } from "node:crypto";
import type { CellValue, SheetsGateway } from "../sheets/gateway";
import { TabStore } from "../sheets/tabStore";
import { UKURAN_KONTEN, type Konten, type UkuranKonten } from "./types";

export const KONTEN_TAB = "Konten";
export const KONTEN_HEADER = [
  "id", "tugas_id", "versi", "ukuran", "drive_file_id", "nama_file", "tautan_desain",
  "foto_dipakai", "teks_utama", "judul", "deskripsi", "cta", "dibuat",
];

const str = (v: CellValue | undefined): string => (v === undefined ? "" : String(v)).trim();
const raw = (v: CellValue | undefined): string => (v === undefined ? "" : String(v));
const hex8 = () => randomUUID().replace(/-/g, "").slice(0, 8);

export const idKonten = (): string => "knt_" + hex8();

function parseKonten(row: CellValue[]): Konten | null {
  const id = str(row[0]);
  const ukuran = str(row[3]);
  const versi = Number(str(row[2]));
  if (!id || !str(row[1]) || !Number.isInteger(versi) || versi < 1) return null;
  if (!(UKURAN_KONTEN as readonly string[]).includes(ukuran)) return null;
  const foto = raw(row[7]);
  return {
    id,
    tugasId: str(row[1]),
    versi,
    ukuran: ukuran as UkuranKonten,
    driveFileId: str(row[4]),
    namaFile: str(row[5]),
    tautanDesain: str(row[6]),
    fotoDipakai: foto === "" ? [] : foto.split("\n"),
    teksUtama: raw(row[8]),
    judul: raw(row[9]),
    deskripsi: raw(row[10]),
    cta: raw(row[11]),
    dibuat: str(row[12]),
  };
}

const kontenRow = (k: Konten): CellValue[] => [
  k.id, k.tugasId, k.versi, k.ukuran, k.driveFileId, k.namaFile, k.tautanDesain,
  k.fotoDipakai.join("\n"), k.teksUtama, k.judul, k.deskripsi, k.cta, k.dibuat,
];

export class KontenRepo {
  private store: TabStore;
  constructor(gw: SheetsGateway, spreadsheetId: string) {
    this.store = new TabStore(gw, spreadsheetId, KONTEN_TAB, KONTEN_HEADER);
  }

  async list(f: { tugasId: string }): Promise<Konten[]> {
    const rows = await this.store.rows();
    return rows
      .map(parseKonten)
      .filter((k): k is Konten => k !== null && k.tugasId === f.tugasId);
  }

  async appendMany(k: Konten[]): Promise<void> {
    await this.store.append(k.map(kontenRow));
  }
}
