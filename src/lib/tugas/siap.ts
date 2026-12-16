import { jenisMeta } from "../aksi/types";
import type { JenisTugas, Tugas } from "./types";

/** Jenis tugas yang boleh dikerjakan agen lewat "Kerjakan sekarang". */
export const JENIS_KONTEN: readonly JenisTugas[] = [
  "umum",
  "brief",
  "copy",
  "storyboard video",
  "konten gambar",
  "konten video",
];

/** Tugas `dikerjakan` yang diubah kurang dari ini lalu dianggap sedang dikerjakan sesi lain. */
export const SEDANG_DIKERJAKAN_MS = 30 * 60 * 1000;

/**
 * Semua copy saudara (bukan dirinya, bukan `dibatalkan`) harus `disetujui`; tanpa copy saudara = benar.
 * `saudara` = tugas dengan keputusan dan induk yang sama. Aturan yang sama dengan gerbang di alur.
 */
export function copySaudaraDisetujui(saudara: Tugas[], t: Pick<Tugas, "id">): boolean {
  return saudara
    .filter((x) => x.id !== t.id && x.jenis === "copy" && x.status !== "dibatalkan")
    .every((x) => x.status === "disetujui");
}

/** Huruf varian dari judul "Video varian X: …" buatan Pesan konten; null bila judul tidak berlabel. */
function hurufVarianVideo(judul: string): string | null {
  return /^Video varian ([A-D]):/.exec(judul)?.[1] ?? null;
}

/**
 * Storyboard saudara (bukan dirinya) minimal satu `disetujui`, atau yang bernomor `storyboardId` bila diberikan.
 * Video berjudul "Video varian X: …" hanya memakai storyboard berjudul "Storyboard varian X: …" (huruf sama).
 */
export function storyboardSaudaraDisetujui(
  saudara: Tugas[],
  t: Pick<Tugas, "id" | "judul">,
  storyboardId?: string,
): boolean {
  const huruf = hurufVarianVideo(t.judul);
  const disetujui = saudara.filter(
    (x) =>
      x.id !== t.id &&
      x.jenis === "storyboard video" &&
      x.status === "disetujui" &&
      (huruf === null || x.judul.startsWith(`Storyboard varian ${huruf}:`)),
  );
  if (storyboardId !== undefined) return disetujui.some((x) => x.id === storyboardId);
  return disetujui.length > 0;
}

const AKTIF_KONTEN = ["antre", "dikerjakan", "revisi"];

/** `diubah` yang tidak terbaca dianggap sudah lama (tidak menghalangi). */
function sedangDikerjakan(t: Tugas, now: Date): boolean {
  if (t.status !== "dikerjakan") return false;
  const ubah = Date.parse(t.diubah);
  if (Number.isNaN(ubah)) return false;
  return now.getTime() - ubah < SEDANG_DIKERJAKAN_MS;
}

function umumSiap(t: Tugas, semua: Tugas[]): boolean {
  if (t.status === "revisi") return true;
  const anak = semua.filter((x) => x.indukId === t.id);
  if (anak.length === 0) return true;
  return (
    anak.every((x) => x.status === "disetujui" || x.status === "dibatalkan") && anak.some((x) => x.status === "disetujui")
  );
}

/** `semua` = semua tugas satu keputusan. Mengembalikan tugas konten yang bisa langsung dikerjakan agen. */
export function tugasSiapDikerjakan(semua: Tugas[], now: Date): Tugas[] {
  return semua.filter((t) => {
    if (!JENIS_KONTEN.includes(t.jenis) || !AKTIF_KONTEN.includes(t.status)) return false;
    if (sedangDikerjakan(t, now)) return false;
    const saudara = semua.filter((x) => x.indukId === t.indukId);
    switch (t.jenis) {
      case "umum":
        return umumSiap(t, semua);
      case "konten gambar":
      case "storyboard video":
        return copySaudaraDisetujui(saudara, t);
      case "konten video":
        return copySaudaraDisetujui(saudara, t) && storyboardSaudaraDisetujui(saudara, t);
      default:
        return true;
    }
  });
}

/** Alasan singkat bila `tugasSiapDikerjakan` kosong. */
export function alasanBelumSiap(semua: Tugas[], now: Date): string {
  if (semua.some((t) => t.status === "menunggu persetujuan")) return "Menunggu persetujuanmu";
  if (semua.some((t) => sedangDikerjakan(t, now))) return "Sedang dikerjakan agen";
  if (semua.some((t) => (jenisMeta(t.jenis) || t.jenis === "web") && AKTIF_KONTEN.includes(t.status))) {
    return "Sisa tugas menunggu putaran Pekerja";
  }
  return "Tidak ada tugas yang perlu dikerjakan";
}
