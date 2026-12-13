import { randomUUID } from "node:crypto";
import type { CellValue, SheetsGateway } from "../sheets/gateway";
import { TabStore } from "../sheets/tabStore";
import { JENIS_AKSI, STATUS_AKSI, type AksiMeta, type JenisAksi, type MetaIds, type StatusAksi } from "./types";

export const AKSI_TAB = "AksiMeta";
export const AKSI_HEADER = [
  "id", "tugas_id", "program_id", "jenis", "rincian_json", "meta_json", "status", "pesan", "dibuat", "diubah",
];

const str = (v: CellValue | undefined): string => (v === undefined ? "" : String(v)).trim();
const raw = (v: CellValue | undefined): string => (v === undefined ? "" : String(v));
const dalam = (daftar: readonly string[], v: string): boolean => daftar.includes(v);
const hex8 = () => randomUUID().replace(/-/g, "").slice(0, 8);

function objek(s: string): Record<string, unknown> | null {
  let v: unknown;
  try {
    v = JSON.parse(s);
  } catch {
    return null;
  }
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function parseAksi(row: CellValue[]): AksiMeta | null {
  const id = str(row[0]);
  const tugasId = str(row[1]);
  const jenis = str(row[3]);
  const status = str(row[6]);
  if (!id || !tugasId || !dalam(JENIS_AKSI, jenis) || !dalam(STATUS_AKSI, status)) return null;
  const rincian = objek(raw(row[4]));
  const meta = objek(raw(row[5]) || "{}");
  if (!rincian || !meta) return null;
  return {
    id,
    tugasId,
    programId: str(row[2]),
    jenis: jenis as JenisAksi,
    rincian: rincian as AksiMeta["rincian"],
    meta: meta as MetaIds,
    status: status as StatusAksi,
    pesan: raw(row[7]),
    dibuat: str(row[8]),
    diubah: str(row[9]),
  };
}

const aksiRow = (a: AksiMeta): CellValue[] => [
  a.id, a.tugasId, a.programId, a.jenis, JSON.stringify(a.rincian), JSON.stringify(a.meta),
  a.status, a.pesan, a.dibuat, a.diubah,
];

/** Buang kunci bernilai undefined agar tidak menimpa nilai lama. */
function definisi<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Tab AksiMeta: satu aksi per tugas; kiriman ulang agen menimpa baris yang sama. */
export class AksiRepo {
  private store: TabStore;
  constructor(
    gw: SheetsGateway,
    spreadsheetId: string,
    private now: () => Date = () => new Date(),
    private newId: () => string = () => "aks_" + hex8(),
  ) {
    this.store = new TabStore(gw, spreadsheetId, AKSI_TAB, AKSI_HEADER);
  }

  async getByTugas(tugasId: string): Promise<AksiMeta | null> {
    const rows = await this.store.rows();
    for (const r of rows) {
      if (str(r[1]) !== tugasId) continue;
      const a = parseAksi(r);
      if (a) return a;
    }
    return null;
  }

  /** Semua aksi yang terbaca (urutan tab), bisa disaring per program. */
  async list(f: { programId?: string } = {}): Promise<AksiMeta[]> {
    const rows = await this.store.rows();
    return rows
      .map(parseAksi)
      .filter((a): a is AksiMeta => a !== null)
      .filter((a) => f.programId === undefined || a.programId === f.programId);
  }

  async simpanRencana(a: Pick<AksiMeta, "tugasId" | "programId" | "jenis" | "rincian">): Promise<AksiMeta> {
    const rows = await this.store.rows();
    const idx = rows.findIndex((r) => str(r[1]) === a.tugasId);
    const waktu = this.now().toISOString();
    const lama = idx === -1 ? null : rows[idx];
    const baru: AksiMeta = {
      id: (lama && str(lama[0])) || this.newId(),
      tugasId: a.tugasId,
      programId: a.programId,
      jenis: a.jenis,
      rincian: a.rincian,
      meta: {},
      status: "rencana",
      pesan: "",
      dibuat: (lama && str(lama[8])) || waktu,
      diubah: waktu,
    };
    if (idx === -1) await this.store.append([aksiRow(baru)]);
    else await this.store.writeRow(idx, aksiRow(baru));
    return baru;
  }

  async ubah(id: string, patch: Partial<Pick<AksiMeta, "meta" | "status" | "pesan">>): Promise<AksiMeta | null> {
    const rows = await this.store.rows();
    const idx = rows.findIndex((r) => str(r[0]) === id);
    if (idx === -1) return null;
    const cur = parseAksi(rows[idx]);
    if (!cur) return null;
    const next: AksiMeta = { ...cur, ...definisi(patch), diubah: this.now().toISOString() };
    await this.store.writeRow(idx, aksiRow(next));
    return next;
  }
}
