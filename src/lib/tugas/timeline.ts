import { statusAktif } from "./status";
import type { Keputusan, Riwayat, Tugas } from "./types";

export type LangkahTimeline = {
  waktu: string;
  judul: string;
  dari: string;
  ke: string;
  pelaku: string;
  catatan: string;
};

export function susunTimeline(
  k: Keputusan,
  tugas: Tugas[],
  riwayat: Riwayat[],
): { lewat: LangkahTimeline[]; belum: Tugas[] } {
  const judul = new Map<string, string>([[k.id, k.teks]]);
  for (const t of tugas) judul.set(t.id, t.judul);

  const lewat = riwayat
    .filter((r) => judul.has(r.objekId) && (r.objek === "keputusan") === (r.objekId === k.id))
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (a.r.waktu < b.r.waktu ? -1 : a.r.waktu > b.r.waktu ? 1 : a.i - b.i))
    .map(({ r }) => ({
      waktu: r.waktu,
      judul: judul.get(r.objekId) ?? "",
      dari: r.dari,
      ke: r.ke,
      pelaku: r.pelaku,
      catatan: r.catatan,
    }));

  const belum = tugas
    .filter((t) => statusAktif(t.status) || t.status === "menunggu persetujuan")
    .sort((a, b) => (a.dibuat < b.dibuat ? -1 : a.dibuat > b.dibuat ? 1 : 0));

  return { lewat, belum };
}
