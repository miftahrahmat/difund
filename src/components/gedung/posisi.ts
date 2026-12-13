/**
 * Titik karakter di adegan Gedung Difund. Koordinat di ruang akar 3D (1000×758, sama dengan mockup),
 * titik = kaki karakter (tengah bawah). Semua angka diturunkan dari konstanta pemandangan di `latar.ts`.
 * Semua tokoh duduk: di meja kerja, di ruang rapat, di garasi, di balkon, dan pemilik di Kopi Difund.
 */
import type { Peran } from "../../lib/tugas/types";
import { DUDUK_BALKON, KURSI_DEVELOPER, KURSI_GARASI, KURSI_KOPI, KURSI_MEJA, KURSI_RAPAT, type Titik3D } from "./latar";

export type Titik = Titik3D;

export const POSISI: Record<Peran, { kerja: Titik; balkon: Titik }> = {
  analis: { kerja: KURSI_MEJA[0], balkon: DUDUK_BALKON[0] },
  strategi: { kerja: KURSI_RAPAT, balkon: DUDUK_BALKON[1] },
  copywriter: { kerja: KURSI_MEJA[1], balkon: DUDUK_BALKON[2] },
  desainer: { kerja: KURSI_MEJA[2], balkon: DUDUK_BALKON[3] },
  "video editor": { kerja: KURSI_MEJA[3], balkon: DUDUK_BALKON[4] },
  "pengelola iklan": { kerja: KURSI_GARASI, balkon: DUDUK_BALKON[5] },
  developer: { kerja: KURSI_DEVELOPER, balkon: DUDUK_BALKON[6] },
};

/** Pemilik duduk di pojok Kopi Difund. */
export const POSISI_PEMILIK: Titik = KURSI_KOPI;

/** Segarkan hanya saat halaman terlihat dan sudah lewat satu interval sejak penyegaran terakhir. */
export function harusSegarkan(terlihat: boolean, sejakTerakhirMs: number, intervalMs: number): boolean {
  return terlihat && sejakTerakhirMs >= intervalMs;
}
