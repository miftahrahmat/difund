import type { ISODate } from "../dates";

export const LAPORAN_STATUS = ["draf", "siap dibahas", "sudah dibahas"] as const;
export type LaporanStatus = (typeof LAPORAN_STATUS)[number];

export type Angka = { label: string; nilai: string };
export type Temuan = { judul: string; isi: string; angka: Angka[] };
export type Usulan = { judul: string; alasan: string };
export type IsiLaporan = { ringkasan: string; temuan: Temuan[]; usulan: Usulan[] };

export type Laporan = {
  id: string;
  programId: string;
  dari: ISODate;
  sampai: ISODate;
  judul: string;
  status: LaporanStatus;
  dibuat: string;
  diubah: string;
  isi: IsiLaporan;
};

export type Pelaku = "agen" | "pemilik";
