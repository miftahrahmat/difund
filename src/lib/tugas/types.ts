import type { Pelaku } from "../laporan/types";

export const PERAN = ["analis", "strategi", "copywriter", "desainer", "video editor", "pengelola iklan", "developer"] as const;
export type Peran = (typeof PERAN)[number];

export const JENIS_TUGAS = [
  "umum",
  "brief",
  "copy",
  "konten gambar",
  "storyboard video",
  "konten video",
  "iklan baru",
  "kampanye baru",
  "jeda iklan",
  "ubah anggaran",
  "ubah target",
  "web",
] as const;
export type JenisTugas = (typeof JENIS_TUGAS)[number];

export const TUGAS_STATUS = ["antre", "dikerjakan", "menunggu persetujuan", "revisi", "disetujui", "dibatalkan"] as const;
export type TugasStatus = (typeof TUGAS_STATUS)[number];

export const KEPUTUSAN_STATUS = ["usulan", "dikonfirmasi", "ditolak"] as const;
export type KeputusanStatus = (typeof KEPUTUSAN_STATUS)[number];

export type RencanaTugas = { jenis: JenisTugas; peran: Peran; judul: string };

export type Keputusan = {
  id: string;
  rapatId: string;
  rapatJudul: string;
  programId: string;
  laporanId: string;
  teks: string;
  kutipan: string;
  rencana: RencanaTugas[];
  status: KeputusanStatus;
  oleh: Pelaku;
  dibuat: string;
  diubah: string;
};

export type Tugas = {
  id: string;
  keputusanId: string;
  /** "" = tingkat atas */
  indukId: string;
  programId: string;
  jenis: JenisTugas;
  peran: Peran;
  judul: string;
  isi: string;
  status: TugasStatus;
  hasil: string;
  catatanPemilik: string;
  dibuat: string;
  diubah: string;
};

export type Riwayat = {
  waktu: string;
  objek: "keputusan" | "tugas";
  objekId: string;
  dari: string;
  ke: string;
  pelaku: Peran | "pemilik";
  catatan: string;
};
