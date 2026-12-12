const OFFSET_1 = new Set([
  "CLP", "COP", "CRC", "HUF", "IDR", "ISK", "JPY", "KRW", "PYG", "TWD", "VND",
]);

/** Pengali satuan terkecil Graph API untuk mata uang akun. */
export function offsetMataUang(kode: string): 1 | 100 {
  return OFFSET_1.has(kode.toUpperCase()) ? 1 : 100;
}

/** Satuan utama (mis. rupiah) menjadi nilai Graph. */
export function keSatuanMeta(nilai: number, kode: string): number {
  return Math.round(nilai * offsetMataUang(kode));
}

/** Nilai Graph menjadi satuan utama. */
export function dariSatuanMeta(nilai: number | string, kode: string): number {
  const n = Number(nilai);
  return (Number.isFinite(n) ? n : 0) / offsetMataUang(kode);
}
