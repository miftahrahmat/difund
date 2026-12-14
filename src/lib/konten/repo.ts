import { randomUUID } from "node:crypto";
import type { CellValue, SheetsGateway } from "../sheets/gateway";
import { TabStore } from "../sheets/tabStore";
import { UKURAN_KONTEN, type Konten, type UkuranKonten } from "./types";

export const KONTEN_TAB = "Konten";
export const KONTEN_HEADER = [
  "id", "tugas_id", "versi", "ukuran", "drive_file_id", "nama_file", "tautan_desain",
  "foto_dipakai", "teks_utama", "judul", "deskripsi", "cta", "dibuat",
  "media", "sampul_file_id", "narasi_file_id", "kata_file_id", "storyboard_id", "durasi", "musik", "suara",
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
    media: str(row[13]) === "video" ? "video" : "gambar",
    sampulFileId: str(row[14]),
    narasiFileId: str(row[15]),
    kataFileId: str(row[16]),
    storyboardId: str(row[17]),
    durasi: Number.isFinite(Number(str(row[18]))) ? Number(str(row[18])) : 0,
    musik: str(row[19]),
    suara: str(row[20]),
  };
}

const kontenRow = (k: Konten): CellValue[] => [
  k.id, k.tugasId, k.versi, k.ukuran, k.driveFileId, k.namaFile, k.tautanDesain,
  k.fotoDipakai.join("\n"), k.teksUtama, k.judul, k.deskripsi, k.cta, k.dibuat,
  k.media, k.sampulFileId, k.narasiFileId, k.kataFileId, k.storyboardId, k.durasi, k.musik, k.suara,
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
