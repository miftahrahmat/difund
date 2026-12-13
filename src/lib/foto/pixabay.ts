import { z } from "zod";
import { sahFotoWeb } from "../program/fotoWeb";

export const ORIENTASI = ["landscape", "portrait", "square"] as const;
export type Orientasi = (typeof ORIENTASI)[number];

export interface FotoStok {
  nama: string;
  /** Alamat Pixabay (berlaku 24 jam); agen menerimanya sebagai tautan bertanda lewat Difund. */
  src: string;
  alt: string;
  fotografer: string;
  /** Halaman foto di pixabay.com, untuk dicatat di hasil. */
  sumber: string;
  lebar: number;
  tinggi: number;
}

export const LISENSI_PIXABAY =
  "Lisensi konten Pixabay: gratis untuk iklan, tanpa wajib atribusi. Jangan menampilkan orang yang dapat dikenali secara merendahkan atau seolah mendukung lembaga, dan jangan menjual ulang foto apa adanya.";

export class PixabayGagal extends Error {}

const respons = z.object({
  hits: z.array(
    z.object({
      id: z.number(),
      pageURL: z.string(),
      tags: z.string().nullish(),
      largeImageURL: z.string(),
      imageWidth: z.number(),
      imageHeight: z.number(),
      user: z.string().nullish(),
    }),
  ),
});

const PER_HALAMAN = 20;
// Ketentuan API Pixabay: hasil pencarian disimpan (cache) 24 jam. Disimpan sedikit lebih singkat
// karena alamat gambarnya sendiri hanya berlaku 24 jam.
const SIMPAN_MS = 20 * 3600_000;
const MAKS_CACHE = 200;
const cache = new Map<string, { sampai: number; foto: FotoStok[] }>();

export function kosongkanCachePixabay(): void {
  cache.clear();
}

const ORIENTASI_PIXABAY: Record<Orientasi, string> = { landscape: "horizontal", portrait: "vertical", square: "all" };

export async function cariPixabay(
  kataKunci: string,
  opts: { apiKey: string; orientasi?: Orientasi; fetchImpl?: typeof fetch; now?: () => number },
): Promise<FotoStok[]> {
  const now = (opts.now ?? Date.now)();
  const kunci = `${kataKunci.toLowerCase()}|${opts.orientasi ?? ""}`;
  const tersimpan = cache.get(kunci);
  if (tersimpan && tersimpan.sampai > now) return tersimpan.foto;

  const u = new URL("https://pixabay.com/api/");
  u.searchParams.set("key", opts.apiKey);
  u.searchParams.set("q", kataKunci);
  u.searchParams.set("image_type", "photo");
  u.searchParams.set("safesearch", "true");
  u.searchParams.set("per_page", String(PER_HALAMAN));
  u.searchParams.set("orientation", ORIENTASI_PIXABAY[opts.orientasi ?? "square"]);
  const f = opts.fetchImpl ?? fetch;
  let r: Response;
  try {
    r = await f(u.toString(), {
      headers: { "User-Agent": "Difund/1.0" },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // pesan galat jaringan bisa memuat alamat lengkap beserta kunci: jangan diteruskan
    throw new PixabayGagal("Pixabay tidak bisa dihubungi");
  }
  if (r.status === 429) throw new PixabayGagal("Batas pencarian Pixabay habis, coba lagi sebentar lagi");
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new PixabayGagal("Kunci API Pixabay ditolak");
  if (!r.ok) throw new PixabayGagal(`Pixabay sedang tidak bisa dipakai (HTTP ${r.status})`);
  const p = respons.safeParse(await r.json().catch(() => null));
  if (!p.success) throw new PixabayGagal("Jawaban Pixabay tidak dikenali");
  const foto = p.data.hits
    .filter((x) => sahFotoWeb(x.largeImageURL) && x.pageURL.startsWith("https://pixabay.com/"))
    .map((x) => ({
      nama: `pixabay-${x.id}.jpg`,
      src: x.largeImageURL,
      alt: (x.tags ?? "").slice(0, 200),
      fotografer: (x.user ?? "").slice(0, 100),
      sumber: x.pageURL,
      lebar: x.imageWidth,
      tinggi: x.imageHeight,
    }));
  if (cache.size >= MAKS_CACHE) cache.clear();
  cache.set(kunci, { sampai: now + SIMPAN_MS, foto });
  return foto;
}
