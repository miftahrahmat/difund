export const JENIS_PERUBAHAN = ["jeda", "anggaran"] as const;
export const LEVEL_PERUBAHAN = ["campaign", "adset", "ad"] as const;
/**
 * `belum pasti`: dicatat sebelum tulisan ke Meta, dan tetap begitu bila hasilnya tidak bisa dipastikan (Meta tidak
 * menjawab jelas dan keadaannya tidak terbaca). Dihitung seperti `berhasil` oleh batas 72 jam dan pemantauan, dan
 * bisa dibatalkan pemilik bila keadaan Meta sama dengan `sesudah`.
 */
export const STATUS_PERUBAHAN = ["berhasil", "gagal", "dibatalkan", "belum pasti"] as const;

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
  /** ISO timestamp saat pemilik membatalkan; "" bila belum (atau baris lama sebelum kolom ini ada). */
  dibatalkanPada: string;
};

/**
 * Waktu terakhir Difund menyentuh objek lewat perubahan ini: waktu pembatalan bila lebih baru dari `waktu`.
 * Pembatalan oleh pemilik juga perubahan, jadi jeda 72 jam dan perubahan terakhir dihitung dari situ.
 */
export function waktuTerakhir(p: Pick<PerubahanAgen, "waktu" | "dibatalkanPada">): string {
  return p.dibatalkanPada && Date.parse(p.dibatalkanPada) > Date.parse(p.waktu) ? p.dibatalkanPada : p.waktu;
}
