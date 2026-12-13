import { z } from "zod";
import { namaFotoWeb, sahFotoWeb } from "../program/fotoWeb";

export const ORIENTASI = ["landscape", "portrait", "square"] as const;
export type Orientasi = (typeof ORIENTASI)[number];

export interface FotoStok {
  nama: string;
  /** Alamat asli di images.pexels.com; agen menerimanya sebagai tautan bertanda lewat Difund. */
  src: string;
  alt: string;
  fotografer: string;
  /** Halaman foto di pexels.com, untuk dicatat di hasil. */
  sumber: string;
  lebar: number;
  tinggi: number;
}

export const LISENSI_PEXELS =
  "Lisensi Pexels: gratis untuk iklan, tanpa wajib atribusi. Orang di foto tidak boleh ditampilkan secara merendahkan atau seolah mendukung produk/lembaga, dan foto tidak boleh dijual ulang apa adanya.";

export class PexelsGagal extends Error {}

const respons = z.object({
  photos: z.array(
    z.object({
      id: z.number(),
      width: z.number(),
      height: z.number(),
      url: z.string(),
      photographer: z.string(),
      alt: z.string().nullish(),
      src: z.object({ original: z.string() }),
    }),
  ),
});

const PER_HALAMAN = 15;

export async function cariPexels(
  kataKunci: string,
  opts: { apiKey: string; orientasi?: Orientasi; fetchImpl?: typeof fetch },
): Promise<FotoStok[]> {
  const u = new URL("https://api.pexels.com/v1/search");
  u.searchParams.set("query", kataKunci);
  u.searchParams.set("per_page", String(PER_HALAMAN));
  if (opts.orientasi) u.searchParams.set("orientation", opts.orientasi);
  const f = opts.fetchImpl ?? fetch;
  const r = await f(u.toString(), {
    headers: { Authorization: opts.apiKey, "User-Agent": "Difund/1.0" },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (r.status === 429) throw new PexelsGagal("Batas pencarian Pexels habis, coba lagi nanti");
  if (r.status === 401 || r.status === 403) throw new PexelsGagal("Kunci API Pexels ditolak");
  if (!r.ok) throw new PexelsGagal(`Pexels sedang tidak bisa dipakai (HTTP ${r.status})`);
  const p = respons.safeParse(await r.json().catch(() => null));
  if (!p.success) throw new PexelsGagal("Jawaban Pexels tidak dikenali");
  return p.data.photos
    .filter((x) => sahFotoWeb(x.src.original) && x.url.startsWith("https://www.pexels.com/"))
    .map((x) => ({
      nama: namaFotoWeb(x.src.original),
      src: x.src.original,
      alt: (x.alt ?? "").slice(0, 200),
      fotografer: x.photographer.slice(0, 100),
      sumber: x.url,
      lebar: x.width,
      tinggi: x.height,
    }));
}
