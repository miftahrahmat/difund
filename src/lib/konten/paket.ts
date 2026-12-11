import type { Konten } from "./types";

export type GambarPaket = Konten & { url: string };
export type VersiPaket = {
  versi: number;
  dibuat: string;
  gambar: GambarPaket[];
  teks: { utama: string; judul: string; deskripsi: string; cta: string };
  fotoDipakai: string[];
  tautanDesain: string[];
};

/** Kelompokkan baris konten per versi (terbaru dulu); gambar urut menurut nama berkas. */
export function susunPaket(konten: Konten[], tautan: (fileId: string) => string): VersiPaket[] {
  const per = new Map<number, Konten[]>();
  for (const k of konten) per.set(k.versi, [...(per.get(k.versi) ?? []), k]);
  return [...per.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([versi, baris]) => {
      const p = baris[0];
      return {
        versi,
        dibuat: p.dibuat,
        gambar: [...baris]
          .sort((a, b) => (a.namaFile < b.namaFile ? -1 : a.namaFile > b.namaFile ? 1 : 0))
          .map((k) => ({ ...k, url: tautan(k.driveFileId) })),
        teks: { utama: p.teksUtama, judul: p.judul, deskripsi: p.deskripsi, cta: p.cta },
        fotoDipakai: p.fotoDipakai,
        tautanDesain: [...new Set(baris.map((k) => k.tautanDesain).filter(Boolean))],
      };
    });
}

type Judul = { judul: string; isi: string; hasil?: string; jenis?: string };

/** Brief asal untuk tugas konten gambar: sub-tugas `brief` saudara bila ada, kalau tidak tugas induk. */
export function pilihBriefAsal(
  induk: { judul: string; isi: string } | null,
  saudara: Judul[],
): { judul: string; isi: string } | null {
  const b = saudara.find((s) => s.jenis === "brief");
  if (b) return { judul: b.judul, isi: b.hasil || b.isi };
  return induk ? { judul: induk.judul, isi: induk.isi } : null;
}
