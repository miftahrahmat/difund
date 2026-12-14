export type Rentang =
  | { jenis: "utuh" }
  | { jenis: "sebagian"; awal: number; akhir: number }
  | { jenis: "tidak-terpenuhi" };

const UTUH: Rentang = { jenis: "utuh" };

/**
 * Membaca header Range satu rentang bytes (RFC 9110). Header yang tidak dikenali,
 * rusak, atau berisi beberapa rentang diabaikan: berkas dilayani utuh.
 */
export function bacaRentang(header: string | null, ukuran: number): Rentang {
  if (!header) return UTUH;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return UTUH;
  if (m[1] === "") {
    // Akhiran: N byte terakhir.
    const n = Number(m[2]);
    if (n === 0 || ukuran === 0) return { jenis: "tidak-terpenuhi" };
    return { jenis: "sebagian", awal: Math.max(0, ukuran - n), akhir: ukuran - 1 };
  }
  const awal = Number(m[1]);
  const akhir = m[2] === "" ? Infinity : Number(m[2]);
  if (akhir < awal) return UTUH;
  if (awal >= ukuran) return { jenis: "tidak-terpenuhi" };
  return { jenis: "sebagian", awal, akhir: Math.min(akhir, ukuran - 1) };
}
