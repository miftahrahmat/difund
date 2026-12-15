import { addDays, yesterdayJakarta, type ISODate } from "../dates";
import type { StrukturKampanye } from "../meta/pantau";

export const PERIODE_ANALISIS = ["sejak tayang", "7 hari"] as const;
export type PeriodeAnalisis = (typeof PERIODE_ANALISIS)[number];
export type Rentang = { dari: ISODate; sampai: ISODate };
export type Pengingat = { programId: string; nama: string; umur: number; dibuat: ISODate };

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const UMUR_PENGINGAT_MIN = 4;
const UMUR_PENGINGAT_MAX = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Tanggal WIB dari stempel Meta (`2026-12-01T10:00:00+0700`); null bila tidak terbaca. */
export function tanggalWib(stempel: string): ISODate | null {
  const rapi = stempel.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const ms = Date.parse(rapi);
  if (Number.isNaN(ms)) return null;
  return new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

export function hariIniJakarta(now: Date = new Date()): ISODate {
  return addDays(yesterdayJakarta(now), 1);
}

/** Hari dibuat dihitung sebagai hari ke-1. */
export function umurHari(dibuat: ISODate, hariIni: ISODate): number {
  return Math.round((Date.parse(hariIni) - Date.parse(dibuat)) / DAY_MS) + 1;
}

/** Iklan berstatus ACTIVE yang paling baru dibuat di semua kampanye dan ad set. */
export function iklanAktifTerbaru(
  struktur: StrukturKampanye[],
): { id: string; nama: string; dibuat: ISODate } | null {
  let terbaik: { id: string; nama: string; dibuat: ISODate } | null = null;
  for (const k of struktur) {
    for (const s of k.adset) {
      for (const i of s.iklan) {
        if (i.status !== "ACTIVE") continue;
        const dibuat = tanggalWib(i.dibuat);
        if (!dibuat) continue;
        if (!terbaik || dibuat > terbaik.dibuat) terbaik = { id: i.id, nama: i.nama, dibuat };
      }
    }
  }
  return terbaik;
}

export function hitungRentang(
  periode: PeriodeAnalisis,
  kemarin: ISODate,
  dibuat: ISODate | null,
): { ok: true; rentang: Rentang } | { ok: false; error: string } {
  if (periode === "7 hari") {
    return { ok: true, rentang: { dari: addDays(kemarin, -6), sampai: kemarin } };
  }
  if (!dibuat) return { ok: false, error: "Program ini belum punya iklan aktif" };
  if (dibuat > kemarin) {
    return { ok: false, error: "Iklan terbaru baru dibuat hari ini, datanya belum ada. Coba lagi besok" };
  }
  if (addDays(dibuat, 92) < kemarin) {
    return { ok: false, error: "Iklan terbaru sudah lebih dari 93 hari. Pakai 7 hari terakhir" };
  }
  return { ok: true, rentang: { dari: dibuat, sampai: kemarin } };
}

export function cariPengingat(
  program: { id: string; nama: string },
  struktur: StrukturKampanye[],
  laporan: { programId: string; sampai: ISODate }[],
  hariIni: ISODate,
): Pengingat | null {
  const iklan = iklanAktifTerbaru(struktur);
  if (!iklan) return null;
  const umur = umurHari(iklan.dibuat, hariIni);
  if (umur < UMUR_PENGINGAT_MIN || umur > UMUR_PENGINGAT_MAX) return null;
  const batas = addDays(iklan.dibuat, 2);
  if (laporan.some((l) => l.programId === program.id && l.sampai >= batas)) return null;
  return { programId: program.id, nama: program.nama, umur, dibuat: iklan.dibuat };
}
