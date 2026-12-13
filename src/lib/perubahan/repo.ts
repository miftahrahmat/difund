import { randomUUID } from "node:crypto";
import type { CellValue, SheetsGateway } from "../sheets/gateway";
import { TabStore } from "../sheets/tabStore";
import {
  JENIS_PERUBAHAN, LEVEL_PERUBAHAN, STATUS_PERUBAHAN,
  type JenisPerubahan, type LevelPerubahan, type PerubahanAgen, type StatusPerubahan,
} from "./types";

export const PERUBAHAN_TAB = "PerubahanAgen";
export const PERUBAHAN_HEADER = [
  "id", "program_id", "waktu", "jenis", "level", "target_id", "nama_target", "sebelum", "sesudah", "alasan", "status", "pesan",
  "dibatalkan_pada",
];

const str = (v: CellValue | undefined): string => (v === undefined ? "" : String(v)).trim();
const raw = (v: CellValue | undefined): string => (v === undefined ? "" : String(v));
const dalam = (daftar: readonly string[], v: string): boolean => daftar.includes(v);
const hex8 = () => randomUUID().replace(/-/g, "").slice(0, 8);

function parsePerubahan(row: CellValue[]): PerubahanAgen | null {
  const id = str(row[0]);
  const jenis = str(row[3]);
  const level = str(row[4]);
  const status = str(row[10]);
  if (!id || !dalam(JENIS_PERUBAHAN, jenis) || !dalam(LEVEL_PERUBAHAN, level) || !dalam(STATUS_PERUBAHAN, status)) {
    return null;
  }
  return {
    id,
    programId: str(row[1]),
    waktu: str(row[2]),
    jenis: jenis as JenisPerubahan,
    level: level as LevelPerubahan,
    targetId: str(row[5]),
    namaTarget: raw(row[6]),
    sebelum: str(row[7]),
    sesudah: str(row[8]),
    alasan: raw(row[9]),
    status: status as StatusPerubahan,
    pesan: raw(row[11]),
    dibatalkanPada: str(row[12]),
  };
}

const perubahanRow = (p: PerubahanAgen): CellValue[] => [
  p.id, p.programId, p.waktu, p.jenis, p.level, p.targetId, p.namaTarget, p.sebelum, p.sesudah, p.alasan, p.status, p.pesan, p.dibatalkanPada,
];

/** Tab PerubahanAgen: catatan perubahan langsung oleh agen (jeda iklan, ubah anggaran). */
export class PerubahanRepo {
  private store: TabStore;
  constructor(
    gw: SheetsGateway,
    spreadsheetId: string,
    private now: () => Date = () => new Date(),
    private newId: () => string = () => "prb_" + hex8(),
  ) {
    this.store = new TabStore(gw, spreadsheetId, PERUBAHAN_TAB, PERUBAHAN_HEADER);
  }

  /** Terbaru dulu. `sejak` (ISO) inklusif pada `waktu`. */
  async list(f: { programId?: string; sejak?: string } = {}): Promise<PerubahanAgen[]> {
    const rows = await this.store.rows();
    return rows
      .map(parsePerubahan)
      .filter((p): p is PerubahanAgen => p !== null)
      .filter((p) => (f.programId === undefined || p.programId === f.programId) && (f.sejak === undefined || p.waktu >= f.sejak))
      .sort((a, b) => (a.waktu < b.waktu ? 1 : a.waktu > b.waktu ? -1 : 0));
  }

  async get(id: string): Promise<PerubahanAgen | null> {
    const rows = await this.store.rows();
    for (const r of rows) {
      if (str(r[0]) !== id) continue;
      const p = parsePerubahan(r);
      if (p) return p;
    }
    return null;
  }

  async tambah(p: Omit<PerubahanAgen, "id" | "waktu" | "dibatalkanPada">): Promise<PerubahanAgen> {
    const baru: PerubahanAgen = { ...p, id: this.newId(), waktu: this.now().toISOString(), dibatalkanPada: "" };
    await this.store.append([perubahanRow(baru)]);
    return baru;
  }

  async ubah(
    id: string,
    patch: Partial<Pick<PerubahanAgen, "status" | "pesan" | "dibatalkanPada">>,
  ): Promise<PerubahanAgen | null> {
    const rows = await this.store.rows();
    const idx = rows.findIndex((r) => str(r[0]) === id);
    if (idx === -1) return null;
    const cur = parsePerubahan(rows[idx]);
    if (!cur) return null;
    const next: PerubahanAgen = {
      ...cur,
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.pesan !== undefined ? { pesan: patch.pesan } : {}),
      ...(patch.dibatalkanPada !== undefined ? { dibatalkanPada: patch.dibatalkanPada } : {}),
    };
    await this.store.writeRow(idx, perubahanRow(next));
    return next;
  }
}
