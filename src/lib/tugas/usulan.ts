import type { Usulan } from "../laporan/types";
import type { RencanaTugas } from "./types";

export const MAKS_TEKS = 500;
export const MAKS_KUTIPAN = 1000;
export const MAKS_JUDUL = 160;

type Isi = { teks: string; kutipan: string; rencana: RencanaTugas[] };

const potong = (s: string, maks: number) => (s.length <= maks ? s : `${s.slice(0, maks - 1).trimEnd()}…`);
const sambung = (lama: string, baru: string, maks: number) =>
  potong(lama.trim() ? `${lama.trim()}\n${baru}` : baru, maks);

/**
 * Tambahkan satu usulan laporan ke isi formulir keputusan: judul ke keputusan, alasan ke kutipan, dan satu
 * tugas `umum` berperan `strategi` (agen strategi yang memecahnya jadi sub-tugas). Batas panjang dan jumlah
 * baris rencana dijaga; usulan yang judulnya sudah ada di rencana tidak menambah baris lagi.
 */
export function gabungUsulan(isi: Isi, u: Usulan, maksBaris: number): Isi {
  const judul = potong(u.judul.trim(), MAKS_JUDUL);
  const ada = isi.rencana.some((r) => r.judul.trim() === judul);
  const rencana =
    ada || isi.rencana.length >= maksBaris ? isi.rencana : [...isi.rencana, { jenis: "umum" as const, peran: "strategi" as const, judul }];
  return {
    teks: sambung(isi.teks, u.judul.trim(), MAKS_TEKS),
    kutipan: sambung(isi.kutipan, `Usulan laporan: ${u.alasan.trim()}`, MAKS_KUTIPAN),
    rencana,
  };
}
