import type { CtaMeta } from "../meta/creative";
import type { Level } from "../meta/objek";
import type { GenderAdset, Penempatan, UbahTarget } from "../meta/target";

export const JENIS_AKSI = ["iklan baru", "jeda iklan", "ubah anggaran", "ubah target"] as const;
export type JenisAksi = (typeof JENIS_AKSI)[number];

export const STATUS_AKSI = ["rencana", "diproses", "disiapkan", "selesai", "gagal", "diarsipkan"] as const;
export type StatusAksi = (typeof STATUS_AKSI)[number];

/**
 * Ad set baru (PAUSED) di kampanye program. Pengaturan pengiriman (tujuan optimasi, piksel, atribusi, lokasi)
 * disalin dari `acuanAdsetId`, ad set lain di kampanye yang sama; umur, gender, dan penempatan dari rencana.
 */
export type AdsetBaru = {
  kampanyeId: string;
  acuanAdsetId: string;
  nama: string;
  umurMin: number;
  umurMaks: number;
  gender: GenderAdset;
  penempatan: Penempatan;
  /** Satuan utama mata uang akun (rupiah). Wajib bila kampanye tidak memakai anggaran kampanye; null bila memakai. */
  anggaranHarian: number | null;
  alasan: string;
};

/** Tepat satu dari `adsetId` (ad set yang sudah ada) atau `adsetBaru`; `adsetId` kosong bila ad set baru. */
export type RincianIklanBaru = {
  kontenTugasId: string;
  versi: number;
  adsetId: string;
  adsetBaru?: AdsetBaru;
  namaIklan: string;
  urlTujuan: string;
  cta: CtaMeta;
};
export type RincianJeda = { level: Level; targetId: string; alasan: string };
export type RincianAnggaran = {
  level: "campaign" | "adset";
  targetId: string;
  /** Satuan utama mata uang akun (rupiah untuk IDR). */
  anggaranHarianBaru: number;
  alasan: string;
};
/** Ubah umur, gender, dan/atau penempatan ad set yang sudah ada; minimal satu isian `target`. */
export type RincianTarget = { adsetId: string; target: UbahTarget; alasan: string };
/** `cta`: tombol yang dipakai creative tersimpan (bisa beda dari rincian bila Meta menolak tombol rencana). */
/** `adsetBaruId`: ad set yang dibuat Difund untuk aksi ini (hanya bila rincian memakai `adsetBaru`). */
export type MetaIds = {
  hashFeed?: string;
  hashStory?: string;
  creativeId?: string;
  cta?: CtaMeta;
  adsetBaruId?: string;
  adId?: string;
};

export type AksiMeta = {
  id: string;
  tugasId: string;
  programId: string;
  jenis: JenisAksi;
  rincian: RincianIklanBaru | RincianJeda | RincianAnggaran | RincianTarget;
  meta: MetaIds;
  status: StatusAksi;
  pesan: string;
  dibuat: string;
  diubah: string;
};

/** Tugas Meta = tugas yang dijalankan lewat aksi, bukan tombol Setujui biasa. */
export function jenisMeta(jenis: string): jenis is JenisAksi {
  return (JENIS_AKSI as readonly string[]).includes(jenis);
}

/** Jenis aksi menurut bentuk rinciannya. */
export function jenisRincian(r: AksiMeta["rincian"]): JenisAksi {
  if ("kontenTugasId" in r) return "iklan baru";
  if ("anggaranHarianBaru" in r) return "ubah anggaran";
  if ("target" in r) return "ubah target";
  return "jeda iklan";
}
