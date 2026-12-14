export const UKURAN_KONTEN = ["1080x1080", "1080x1350", "1080x1920"] as const;
export type UkuranKonten = (typeof UKURAN_KONTEN)[number];

export type MediaKonten = "gambar" | "video";

export type Konten = {
  id: string;
  tugasId: string;
  versi: number;
  ukuran: UkuranKonten;
  driveFileId: string;
  namaFile: string;
  tautanDesain: string;
  fotoDipakai: string[];
  teksUtama: string;
  judul: string;
  deskripsi: string;
  cta: string;
  dibuat: string;
  media: MediaKonten;
  sampulFileId: string;
  narasiFileId: string;
  kataFileId: string;
  storyboardId: string;
  durasi: number; // detik; 0 untuk gambar
  musik: string;
  suara: string;
};
