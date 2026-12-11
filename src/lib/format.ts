/** Format angka untuk tampilan (id-ID). */

const nf0 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

export function angka(n: number): string {
  return nf0.format(Math.round(n));
}

export function rupiah(n: number): string {
  return `Rp${nf0.format(Math.round(n))}`;
}

/** Rupiah ringkas untuk kartu dan sumbu: Rp12,3 jt, Rp1,2 M, Rp850 rb. */
export function rupiahRingkas(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `Rp${nf1.format(n / 1e9)} M`;
  if (a >= 1e6) return `Rp${nf1.format(n / 1e6)} jt`;
  if (a >= 1e3) return `Rp${nf0.format(n / 1e3)} rb`;
  return `Rp${nf0.format(n)}`;
}

/** Persentase dari rasio (0,0123 -> "1,2%"). null/tak hingga -> "–". */
export function persen(r: number | null): string {
  if (r === null || !Number.isFinite(r)) return "–";
  return `${nf1.format(r * 100)}%`;
}

/** Pembagian aman: null bila pembagi 0. */
export function bagi(a: number, b: number): number | null {
  return b === 0 ? null : a / b;
}

export function rupiahAtauStrip(n: number | null): string {
  return n === null || !Number.isFinite(n) ? "–" : rupiah(n);
}
