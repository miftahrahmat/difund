/**
 * Titik karakter di adegan Gedung Difund. Koordinat di ruang akar 3D (1000×758, sama dengan mockup),
 * titik = kaki karakter (tengah bawah). Semua angka diturunkan dari konstanta pemandangan di `latar.ts`.
 */
import { RUANG_KERJA, type Ruang } from "../../lib/gedung/susun";
import type { Peran } from "../../lib/tugas/types";
import { BERDIRI_DEVELOPER, BERDIRI_GARASI, KURSI_MEJA, KURSI_RAPAT, KURSI_TAMU, LANTAI_BALKON, type Titik3D } from "./latar";

export type Titik = Titik3D;

/**
 * Titik kaki di balkon, dari kiri ke kanan. Berjarak ≥ 70 dan menghindari tiang atap depan
 * (titik kaki x 296–370 tertutup tiang).
 */
const BALKON_X = [50, 125, 200, 270, 400, 480, 560] as const;
const balkon = (i: number): Titik => ({ x: BALKON_X[i], y: LANTAI_BALKON.y, z: LANTAI_BALKON.z });

/** Strategi berdiri di sebelah kiri kursinya, di belakang meja rapat. */
const GESER_STRATEGI = -85;

export const POSISI: Record<Peran, { kerja: Titik; balkon: Titik }> = {
  analis: { kerja: KURSI_MEJA[0], balkon: balkon(0) },
  strategi: { kerja: { ...KURSI_RAPAT, x: KURSI_RAPAT.x + GESER_STRATEGI }, balkon: balkon(1) },
  copywriter: { kerja: KURSI_MEJA[1], balkon: balkon(2) },
  desainer: { kerja: KURSI_MEJA[2], balkon: balkon(3) },
  "video editor": { kerja: KURSI_MEJA[3], balkon: balkon(4) },
  "pengelola iklan": { kerja: BERDIRI_GARASI, balkon: balkon(5) },
  developer: { kerja: BERDIRI_DEVELOPER, balkon: balkon(6) },
};

/** Pemilik duduk di sofa ruang tamu. */
export const POSISI_PEMILIK: Titik = KURSI_TAMU;

/** Karakter duduk hanya di meja kerjanya; di ruang lain berdiri. */
export function poseDi(peran: Peran, ruang: Ruang): "berdiri" | "duduk" {
  return ruang === "meja" && RUANG_KERJA[peran] === "meja" ? "duduk" : "berdiri";
}

/** Segarkan hanya saat halaman terlihat dan sudah lewat satu interval sejak penyegaran terakhir. */
export function harusSegarkan(terlihat: boolean, sejakTerakhirMs: number, intervalMs: number): boolean {
  return terlihat && sejakTerakhirMs >= intervalMs;
}
