import type { Keputusan, Tugas } from "./types";

export type KolomPapan = "Antre" | "Dikerjakan" | "Revisi" | "Menunggu kamu" | "Selesai";

const TUJUH_HARI_MS = 7 * 24 * 3600_000;

/** Selesai = disetujui dengan diubah ≤ 7 hari terakhir; dibatalkan tidak tampil. */
export function susunPapan(tugas: Tugas[], now: Date): Record<KolomPapan, Tugas[]> {
  const papan: Record<KolomPapan, Tugas[]> = {
    Antre: [],
    Dikerjakan: [],
    Revisi: [],
    "Menunggu kamu": [],
    Selesai: [],
  };
  for (const t of tugas) {
    if (t.status === "antre") papan.Antre.push(t);
    else if (t.status === "dikerjakan") papan.Dikerjakan.push(t);
    else if (t.status === "revisi") papan.Revisi.push(t);
    else if (t.status === "menunggu persetujuan") papan["Menunggu kamu"].push(t);
    else if (t.status === "disetujui") {
      const waktu = Date.parse(t.diubah);
      if (!Number.isNaN(waktu) && now.getTime() - waktu <= TUJUH_HARI_MS) papan.Selesai.push(t);
    }
  }
  return papan;
}

export function menungguKamu(keputusan: Keputusan[], tugas: Tugas[]): { usulan: Keputusan[]; tugas: Tugas[] } {
  return {
    usulan: keputusan.filter((k) => k.status === "usulan"),
    tugas: tugas.filter((t) => t.status === "menunggu persetujuan"),
  };
}
