import type { ISODate } from "../dates";

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Pecah di baris kosong atau baris baru, buang yang kosong, trim. */
export function paragraf(teks: string): string[] {
  return teks
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

function bagian(d: ISODate): { y: number; m: number; d: number } {
  const [y, m, dd] = d.split("-").map(Number);
  return { y, m, d: dd };
}

/** "1–7 Des 2026", "28 Nov–4 Des 2026", "29 Des 2026–4 Jan 2027". */
export function periodeLabel(dari: ISODate, sampai: ISODate): string {
  const a = bagian(dari);
  const b = bagian(sampai);
  const awal = `${a.d} ${BULAN[a.m - 1]}`;
  const akhir = `${b.d} ${BULAN[b.m - 1]} ${b.y}`;
  if (dari === sampai) return akhir;
  if (a.y !== b.y) return `${awal} ${a.y}–${akhir}`;
  if (a.m !== b.m) return `${awal}–${akhir}`;
  return `${a.d}–${akhir}`;
}

/** Waktu ISO UTC ke WIB: "8 Des 2026 07.05". */
export function waktuLabel(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const w = new Date(t + 7 * 3600_000);
  const jam = String(w.getUTCHours()).padStart(2, "0");
  const menit = String(w.getUTCMinutes()).padStart(2, "0");
  return `${w.getUTCDate()} ${BULAN[w.getUTCMonth()]} ${w.getUTCFullYear()} ${jam}.${menit}`;
}
