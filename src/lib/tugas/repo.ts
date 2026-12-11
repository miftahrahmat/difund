import { randomUUID } from "node:crypto";
import type { CellValue, SheetsGateway } from "../sheets/gateway";
import { TabStore } from "../sheets/tabStore";
import {
  JENIS_TUGAS,
  KEPUTUSAN_STATUS,
  PERAN,
  TUGAS_STATUS,
  type JenisTugas,
  type Keputusan,
  type KeputusanStatus,
  type Peran,
  type RencanaTugas,
  type Riwayat,
  type Tugas,
  type TugasStatus,
} from "./types";

export const KEPUTUSAN_TAB = "Keputusan";
export const KEPUTUSAN_HEADER = [
  "id", "rapat_id", "rapat_judul", "program_id", "laporan_id", "teks",
  "kutipan", "rencana_json", "status", "oleh", "dibuat", "diubah",
];
export const TUGAS_TAB = "Tugas";
export const TUGAS_HEADER = [
  "id", "keputusan_id", "induk_id", "program_id", "jenis", "peran", "judul",
  "isi", "status", "hasil", "catatan_pemilik", "dibuat", "diubah",
];
export const RIWAYAT_TAB = "Riwayat";
export const RIWAYAT_HEADER = ["waktu", "objek", "objek_id", "dari", "ke", "pelaku", "catatan"];

const str = (v: CellValue | undefined): string => (v === undefined ? "" : String(v)).trim();
const raw = (v: CellValue | undefined): string => (v === undefined ? "" : String(v));
const dalam = (daftar: readonly string[], v: string): boolean => daftar.includes(v);
const hex8 = () => randomUUID().replace(/-/g, "").slice(0, 8);
const urut = <T>(arr: T[], k: (x: T) => string): T[] =>
  arr.sort((a, b) => (k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0));

function parseRencana(s: string): RencanaTugas[] | null {
  let v: unknown;
  try {
    v = JSON.parse(s);
  } catch {
    return null;
  }
  if (!Array.isArray(v)) return null;
  for (const it of v) {
    if (typeof it !== "object" || it === null) return null;
    const o = it as Record<string, unknown>;
    if (typeof o.judul !== "string") return null;
    if (typeof o.jenis !== "string" || !dalam(JENIS_TUGAS, o.jenis)) return null;
    if (typeof o.peran !== "string" || !dalam(PERAN, o.peran)) return null;
  }
  return (v as RencanaTugas[]).map((r) => ({ jenis: r.jenis, peran: r.peran, judul: r.judul }));
}

function parseKeputusan(row: CellValue[]): Keputusan | null {
  const id = str(row[0]);
  const status = str(row[8]);
  const oleh = str(row[9]);
  if (!id || !dalam(KEPUTUSAN_STATUS, status) || (oleh !== "agen" && oleh !== "pemilik")) return null;
  const rencana = parseRencana(raw(row[7]));
  if (!rencana) return null;
  return {
    id,
    rapatId: str(row[1]),
    rapatJudul: raw(row[2]),
    programId: str(row[3]),
    laporanId: str(row[4]),
    teks: raw(row[5]),
    kutipan: raw(row[6]),
    rencana,
    status: status as KeputusanStatus,
    oleh,
    dibuat: str(row[10]),
    diubah: str(row[11]),
  };
}

const keputusanRow = (k: Keputusan): CellValue[] => [
  k.id, k.rapatId, k.rapatJudul, k.programId, k.laporanId, k.teks,
  k.kutipan, JSON.stringify(k.rencana), k.status, k.oleh, k.dibuat, k.diubah,
];

function parseTugas(row: CellValue[]): Tugas | null {
  const id = str(row[0]);
  const jenis = str(row[4]);
  const peran = str(row[5]);
  const status = str(row[8]);
  if (!id || !dalam(JENIS_TUGAS, jenis) || !dalam(PERAN, peran) || !dalam(TUGAS_STATUS, status)) {
    return null;
  }
  return {
    id,
    keputusanId: str(row[1]),
    indukId: str(row[2]),
    programId: str(row[3]),
    jenis: jenis as JenisTugas,
    peran: peran as Peran,
    judul: raw(row[6]),
    isi: raw(row[7]),
    status: status as TugasStatus,
    hasil: raw(row[9]),
    catatanPemilik: raw(row[10]),
    dibuat: str(row[11]),
    diubah: str(row[12]),
  };
}

const tugasRow = (t: Tugas): CellValue[] => [
  t.id, t.keputusanId, t.indukId, t.programId, t.jenis, t.peran, t.judul,
  t.isi, t.status, t.hasil, t.catatanPemilik, t.dibuat, t.diubah,
];

function parseRiwayat(row: CellValue[]): Riwayat | null {
  const objek = str(row[1]);
  const pelaku = str(row[5]);
  if (!str(row[2]) || (objek !== "keputusan" && objek !== "tugas")) return null;
  if (pelaku !== "pemilik" && !dalam(PERAN, pelaku)) return null;
  return {
    waktu: str(row[0]),
    objek,
    objekId: str(row[2]),
    dari: str(row[3]),
    ke: str(row[4]),
    pelaku: pelaku as Riwayat["pelaku"],
    catatan: raw(row[6]),
  };
}

const riwayatRow = (r: Riwayat): CellValue[] => [
  r.waktu, r.objek, r.objekId, r.dari, r.ke, r.pelaku, r.catatan,
];

export class KeputusanRepo {
  private store: TabStore;
  constructor(
    gw: SheetsGateway,
    spreadsheetId: string,
    private now: () => Date = () => new Date(),
    private newId: () => string = () => "kep_" + hex8(),
  ) {
    this.store = new TabStore(gw, spreadsheetId, KEPUTUSAN_TAB, KEPUTUSAN_HEADER);
  }

  async list(f: { status?: KeputusanStatus; rapatId?: string; programId?: string } = {}): Promise<Keputusan[]> {
    const rows = await this.store.rows();
    const hasil = rows
      .map(parseKeputusan)
      .filter((k): k is Keputusan => k !== null)
      .filter(
        (k) =>
          (f.status === undefined || k.status === f.status) &&
          (f.rapatId === undefined || k.rapatId === f.rapatId) &&
          (f.programId === undefined || k.programId === f.programId),
      );
    return urut(hasil, (k) => k.dibuat);
  }

  async get(id: string): Promise<Keputusan | null> {
    const row = (await this.store.rows()).find((r) => str(r[0]) === id);
    return row ? parseKeputusan(row) : null;
  }

  async create(input: {
    rapatId: string;
    rapatJudul: string;
    programId: string;
    laporanId: string;
    teks: string;
    kutipan: string;
    rencana: RencanaTugas[];
    status: KeputusanStatus;
    oleh: "agen" | "pemilik";
  }): Promise<Keputusan> {
    const waktu = this.now().toISOString();
    const k: Keputusan = { ...input, id: this.newId(), dibuat: waktu, diubah: waktu };
    await this.store.append([keputusanRow(k)]);
    return k;
  }

  async update(
    id: string,
    patch: Partial<Pick<Keputusan, "teks" | "kutipan" | "rencana" | "status" | "programId" | "laporanId">>,
  ): Promise<Keputusan | null> {
    const rows = await this.store.rows();
    const idx = rows.findIndex((r) => str(r[0]) === id);
    if (idx === -1) return null;
    const cur = parseKeputusan(rows[idx]);
    if (!cur) return null;
    const next: Keputusan = { ...cur, ...definisi(patch), diubah: this.now().toISOString() };
    await this.store.writeRow(idx, keputusanRow(next));
    return next;
  }
}

/** Buang kunci bernilai undefined agar tidak menimpa nilai lama. */
function definisi<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export type TugasBaru = Pick<Tugas, "keputusanId" | "indukId" | "programId" | "jenis" | "peran" | "judul" | "isi"> &
  Partial<Pick<Tugas, "status" | "hasil" | "catatanPemilik">>;

export class TugasRepo {
  private store: TabStore;
  constructor(
    gw: SheetsGateway,
    spreadsheetId: string,
    private now: () => Date = () => new Date(),
    private newId: () => string = () => "tgs_" + hex8(),
  ) {
    this.store = new TabStore(gw, spreadsheetId, TUGAS_TAB, TUGAS_HEADER);
  }

  async list(
    f: { status?: TugasStatus[]; programId?: string; keputusanId?: string; indukId?: string } = {},
  ): Promise<Tugas[]> {
    const rows = await this.store.rows();
    const hasil = rows
      .map(parseTugas)
      .filter((t): t is Tugas => t !== null)
      .filter(
        (t) =>
          (f.status === undefined || f.status.includes(t.status)) &&
          (f.programId === undefined || t.programId === f.programId) &&
          (f.keputusanId === undefined || t.keputusanId === f.keputusanId) &&
          (f.indukId === undefined || t.indukId === f.indukId),
      );
    return urut(hasil, (t) => t.dibuat);
  }

  async get(id: string): Promise<Tugas | null> {
    const row = (await this.store.rows()).find((r) => str(r[0]) === id);
    return row ? parseTugas(row) : null;
  }

  async createMany(inputs: TugasBaru[]): Promise<Tugas[]> {
    if (inputs.length === 0) return [];
    const waktu = this.now().toISOString();
    const baru: Tugas[] = inputs.map((i) => ({
      ...i,
      status: i.status ?? "antre",
      hasil: i.hasil ?? "",
      catatanPemilik: i.catatanPemilik ?? "",
      id: this.newId(),
      dibuat: waktu,
      diubah: waktu,
    }));
    await this.store.append(baru.map(tugasRow));
    return baru;
  }

  async update(
    id: string,
    patch: Partial<Pick<Tugas, "status" | "hasil" | "catatanPemilik">>,
  ): Promise<Tugas | null> {
    const rows = await this.store.rows();
    const idx = rows.findIndex((r) => str(r[0]) === id);
    if (idx === -1) return null;
    const cur = parseTugas(rows[idx]);
    if (!cur) return null;
    const next: Tugas = { ...cur, ...definisi(patch), diubah: this.now().toISOString() };
    await this.store.writeRow(idx, tugasRow(next));
    return next;
  }
}

export class RiwayatRepo {
  private store: TabStore;
  constructor(gw: SheetsGateway, spreadsheetId: string) {
    this.store = new TabStore(gw, spreadsheetId, RIWAYAT_TAB, RIWAYAT_HEADER);
  }

  async list(f: { objekId?: string[] } = {}): Promise<Riwayat[]> {
    const rows = await this.store.rows();
    const hasil = rows
      .map(parseRiwayat)
      .filter((r): r is Riwayat => r !== null)
      .filter((r) => f.objekId === undefined || f.objekId.includes(r.objekId));
    return urut(hasil, (r) => r.waktu);
  }

  async append(entries: Riwayat[]): Promise<void> {
    await this.store.append(entries.map(riwayatRow));
  }
}
