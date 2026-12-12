import type { CtaMeta } from "../meta/creative";
import type { Level } from "../meta/objek";

export const JENIS_AKSI = ["iklan baru", "jeda iklan", "ubah anggaran"] as const;
export type JenisAksi = (typeof JENIS_AKSI)[number];

export const STATUS_AKSI = ["rencana", "diproses", "disiapkan", "selesai", "gagal", "diarsipkan"] as const;
export type StatusAksi = (typeof STATUS_AKSI)[number];

export type RincianIklanBaru = {
  kontenTugasId: string;
  versi: number;
  adsetId: string;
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
/** `cta`: tombol yang dipakai creative tersimpan (bisa beda dari rincian bila Meta menolak tombol rencana). */
export type MetaIds = { hashFeed?: string; hashStory?: string; creativeId?: string; cta?: CtaMeta; adId?: string };

export type AksiMeta = {
  id: string;
  tugasId: string;
  programId: string;
  jenis: JenisAksi;
  rincian: RincianIklanBaru | RincianJeda | RincianAnggaran;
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
  return "jeda iklan";
}
