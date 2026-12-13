export const JENIS_PERUBAHAN = ["jeda", "anggaran"] as const;
export const LEVEL_PERUBAHAN = ["campaign", "adset", "ad"] as const;
export const STATUS_PERUBAHAN = ["berhasil", "gagal", "dibatalkan"] as const;

export type JenisPerubahan = (typeof JENIS_PERUBAHAN)[number];
export type LevelPerubahan = (typeof LEVEL_PERUBAHAN)[number];
export type StatusPerubahan = (typeof STATUS_PERUBAHAN)[number];

/**
 * Satu perubahan langsung oleh agen. `sebelum`/`sesudah`: untuk jeda "ACTIVE" atau "PAUSED";
 * untuk anggaran angka rupiah dalam bentuk teks.
 */
export type PerubahanAgen = {
  id: string;
  programId: string;
  /** ISO timestamp. */
  waktu: string;
  jenis: JenisPerubahan;
  level: LevelPerubahan;
  targetId: string;
  namaTarget: string;
  sebelum: string;
  sesudah: string;
  alasan: string;
  status: StatusPerubahan;
  pesan: string;
};
