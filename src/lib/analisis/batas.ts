/** Jeda minimum antar pemicu yang sama (per program dan periode). */
export const JEDA_ANALISIS_MS = 10 * 60 * 1000;

const terakhir = new Map<string, number>();

/** Sisa jeda dalam ms untuk kunci ini; 0 berarti boleh dijalankan. */
export function cekBatas(kunci: string, sekarang: number): number {
  const t = terakhir.get(kunci);
  if (t === undefined) return 0;
  return Math.max(0, t + JEDA_ANALISIS_MS - sekarang);
}

/** Catat pemicu yang berhasil. Jangan dipanggil bila pemicu gagal. */
export function catatPicu(kunci: string, sekarang: number): void {
  for (const [k, t] of terakhir) {
    if (t + JEDA_ANALISIS_MS <= sekarang) terakhir.delete(k);
  }
  terakhir.set(kunci, sekarang);
}

export function resetBatasUntukTes(): void {
  terakhir.clear();
}
