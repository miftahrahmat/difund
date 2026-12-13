export type HalamanProgram = {
  url: string;
  judul: string;
  tagline: string;
  danaTersedia: string;
  mitra: string;
  cerita: string;
  /** Foto kegiatan di halaman program (CDN konten amalsholeh), alamat asli tanpa parameter; cerita lebih dulu. */
  foto: string[];
  diambil: string;
};

const BASE = "https://www.amalsholeh.com";
const MAKS_CERITA = 6000;
const TTL_OK = 6 * 3600_000;
const TTL_GAGAL = 10 * 60_000;
const SLUG_RE = /^[A-Za-z0-9-]+$/;

const ENTITAS: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
};

function dekode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITAS[e.toLowerCase()] ?? m;
  });
}

function teks(fragmen: string): string {
  return dekode(
    fragmen
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function meta(html: string, prop: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const p = /\bproperty\s*=\s*["']([^"']*)["']/i.exec(tag);
    if (!p || p[1] !== prop) continue;
    const c = /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(tag);
    if (c) return dekode(c[1] ?? c[2] ?? "").trim();
  }
  return "";
}

function paragraf(fragmen: string): string[] {
  const hasil: string[] = [];
  for (const m of fragmen.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = teks(m[1]);
    if (t) hasil.push(t);
  }
  return hasil;
}

function ceritaDariCerita(html: string): string {
  const h = />\s*Tentang Program\s*</i.exec(html);
  if (!h) return "";
  const sisa = html.slice(h.index + h[0].length);
  const c = /<div\b[^>]*class\s*=\s*["'][^"']*\bcontent\b/i.exec(sisa);
  if (!c) return "";
  const dariKonten = sisa.slice(c.index + c[0].length);
  // Tanpa penanda Disclaimer batas cerita tidak pasti (bisa memuat daftar donatur): pakai halaman utama.
  const akhir = dariKonten.search(/Disclaimer/i);
  if (akhir < 0) return "";
  const blok = dariKonten.slice(0, akhir);
  const baris: string[] = [];
  for (const m of blok.matchAll(/<(h[2-3]|p)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const t = teks(m[2]);
    if (t && !/^[=\-_\s]+$/.test(t)) baris.push(t);
  }
  return baris.join("\n");
}

function ceritaDariUtama(html: string): string {
  const m = /<h3\b[^>]*>\s*Tentang Program\s*<\/h3>/i.exec(html);
  if (!m) return "";
  const blok = html.slice(m.index + m[0].length);
  const batas = [blok.search(/id\s*=\s*["']btn-donate["']/i), blok.search(/<h3\b/i)].filter((i) => i >= 0);
  if (!batas.length) return "";
  return paragraf(blok.slice(0, Math.min(...batas))).join("\n");
}

const FOTO_RE = /https:\/\/amalsholeh-s3\.imgix\.net\/content\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)/gi;
const MAKS_FOTO = 20;

/**
 * Foto konten dari HTML halaman program (juga yang ada di dalam JSON ber-escape). Sampul dan avatar
 * tidak diambil: sampul biasanya poster bertulisan, avatar foto profil. Gambar dari host lain dilewati.
 */
export function fotoDariHtml(...html: (string | null)[]): string[] {
  const hasil: string[] = [];
  for (const h of html) {
    for (const m of (h ?? "").matchAll(FOTO_RE)) {
      if (!hasil.includes(m[0])) hasil.push(m[0]);
      if (hasil.length >= MAKS_FOTO) return hasil;
    }
  }
  return hasil;
}

export function uraiHalaman(
  htmlUtama: string,
  htmlCerita: string | null,
  url: string,
): Omit<HalamanProgram, "diambil"> {
  const ogJudul = meta(htmlUtama, "og:title");
  const judul = ogJudul.includes(" - ") ? ogJudul.slice(ogJudul.indexOf(" - ") + 3).trim() : ogJudul;
  const tagline = meta(htmlUtama, "og:description");

  const dana = /Dana tersedia[\s\S]{0,800}?(Rp\s*[\d.,]+)/i.exec(htmlUtama);
  const danaTersedia = dana ? dana[1].replace(/\s+/, " ").trim() : "";

  let mitra = "";
  const im = /<h3\b[^>]*>\s*Informasi Mitra\s*<\/h3>/i.exec(htmlUtama);
  if (im) {
    const sisa = htmlUtama.slice(im.index + im[0].length, im.index + im[0].length + 3000);
    const h = /<h3\b[^>]*>([\s\S]*?)<\/h3>/i.exec(sisa);
    if (h) {
      const kandidat = teks(h[1]);
      if (!/^(Tentang Program|Fundraiser|Berita Terbaru|Donatur)$/i.test(kandidat)) mitra = kandidat;
    }
  }

  let cerita = htmlCerita ? ceritaDariCerita(htmlCerita) : "";
  if (!cerita) cerita = ceritaDariUtama(htmlUtama);
  cerita = cerita.slice(0, MAKS_CERITA);
  if (/[\uD800-\uDBFF]$/.test(cerita)) cerita = cerita.slice(0, -1);

  return { url, judul, tagline, danaTersedia, mitra, cerita, foto: fotoDariHtml(htmlCerita, htmlUtama) };
}

type Hasil = { halaman: HalamanProgram | null; galat: string };
const cache = new Map<string, { hasil: Hasil; sampai: number }>();

export function resetHalamanCacheForTests(): void {
  cache.clear();
}

class GalatHalaman extends Error {}

/** Pesan galat beserta kode penyebabnya (mis. "fetch failed (ECONNREFUSED)"), tanpa detail lain. */
function pesanGalat(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const sebab = (e as { cause?: unknown }).cause;
  const kode =
    sebab && typeof sebab === "object" && typeof (sebab as { code?: unknown }).code === "string"
      ? (sebab as { code: string }).code
      : "";
  return /^[A-Z0-9_]{2,40}$/.test(kode) ? `${e.message} (${kode})` : e.message;
}

export async function bacaHalamanProgram(
  slug: string,
  opts: { fetchImpl?: typeof fetch; now?: () => number } = {},
): Promise<Hasil> {
  if (!SLUG_RE.test(slug)) return { halaman: null, galat: "Slug program tidak valid" };
  const now = opts.now ?? Date.now;
  const f = opts.fetchImpl ?? fetch;
  const t = now();
  const tersimpan = cache.get(slug);
  if (tersimpan && tersimpan.sampai > t) return tersimpan.hasil;

  const sekali = (u: string) =>
    f(u, { headers: { "User-Agent": "Difund/1.0" }, redirect: "manual", signal: AbortSignal.timeout(10_000) });
  // galat jaringan (bukan status HTTP) dicoba sekali lagi
  const ambil = (u: string) => sekali(u).catch(() => sekali(u));

  let hasil: Hasil;
  try {
    const url = `${BASE}/${slug}`;
    const [ru, rc] = await Promise.all([
      ambil(url),
      ambil(`${url}/story`).catch(() => null),
    ]);
    if (ru.status === 404) {
      throw new GalatHalaman(
        "Halaman program tidak ditemukan di amalsholeh.com (404). Periksa slug program di Pengaturan.",
      );
    }
    if (ru.status >= 300 && ru.status < 400) {
      throw new GalatHalaman(
        "Halaman program dialihkan oleh amalsholeh.com (kemungkinan slug berubah). Periksa slug program di Pengaturan.",
      );
    }
    if (!ru.ok) throw new Error(`HTTP ${ru.status}`);
    const htmlUtama = await ru.text();
    const htmlCerita = rc && rc.status === 200 ? await rc.text().catch(() => null) : null;
    hasil = {
      halaman: { ...uraiHalaman(htmlUtama, htmlCerita, url), diambil: new Date(t).toISOString() },
      galat: "",
    };
  } catch (e) {
    const galat =
      e instanceof GalatHalaman
        ? e.message
        : `Halaman program tidak bisa dibaca: ${pesanGalat(e)}`;
    hasil = { halaman: null, galat };
  }
  cache.set(slug, { hasil, sampai: t + (hasil.halaman ? TTL_OK : TTL_GAGAL) });
  return hasil;
}
