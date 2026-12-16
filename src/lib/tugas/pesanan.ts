import type { PesanKontenInput } from "./schema";
import type { JenisTugas, Peran } from "./types";

export const JENIS_PESANAN = ["copy saja", "konten gambar", "video"] as const;
export type JenisPesanan = (typeof JENIS_PESANAN)[number];

export type RencanaPesanan = {
  teks: string;
  induk: { judul: string; isi: string };
  sub: { jenis: JenisTugas; peran: Peran; judul: string; isi: string }[];
};

const HURUF = ["A", "B", "C", "D"];

function daftarLabel(n: number): string {
  const label = HURUF.slice(0, n).map((h) => `Varian ${h}`);
  if (label.length === 1) return label[0];
  if (label.length === 2) return `${label[0]} dan ${label[1]}`;
  return `${label.slice(0, -1).join(", ")}, dan ${label[label.length - 1]}`;
}

/** Susunan keputusan, tugas induk, dan sub-tugas dari sebuah pesanan konten (fungsi murni). */
export function susunPesanan(p: PesanKontenInput): RencanaPesanan {
  const akhiran = `\n\nBrief pemilik:\n${p.brief}`;
  const sub: RencanaPesanan["sub"] = [];

  if (p.jenis === "copy saja") {
    sub.push({
      jenis: "copy",
      peran: "copywriter",
      judul: `Copy: ${p.judul}`,
      isi: `Tulis varian copy sesuai SOP copywriting.${akhiran}`,
    });
  } else {
    sub.push({
      jenis: "copy",
      peran: "copywriter",
      judul: `Copy: ${p.judul}`,
      isi: `Tulis ${p.varian} varian copy berlabel ${daftarLabel(p.varian)} sesuai SOP copywriting.${akhiran}`,
    });
    for (const h of HURUF.slice(0, p.varian)) {
      if (p.jenis === "konten gambar") {
        sub.push({
          jenis: "konten gambar",
          peran: "desainer",
          judul: `Gambar varian ${h}: ${p.judul}`,
          isi: `Pakai copy Varian ${h} yang disetujui.${akhiran}`,
        });
      } else {
        sub.push({
          jenis: "storyboard video",
          peran: "video editor",
          judul: `Storyboard varian ${h}: ${p.judul}`,
          isi: `Pakai copy Varian ${h} yang disetujui.${akhiran}`,
        });
        sub.push({
          jenis: "konten video",
          peran: "video editor",
          judul: `Video varian ${h}: ${p.judul}`,
          isi: `Pakai copy Varian ${h} dan storyboard varian ${h} yang disetujui.${akhiran}`,
        });
      }
    }
  }

  return {
    teks: `Pesan konten: ${p.judul}`,
    induk: { judul: p.judul, isi: p.brief },
    sub,
  };
}
