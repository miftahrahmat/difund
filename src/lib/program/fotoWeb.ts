/**
 * Foto luar yang boleh diambil Difund untuk agen: foto halaman program di amalsholeh.com
 * dan foto stok Pexels (hasil pencarian /api/agen/foto-stok).
 */
const FOTO_WEB_RE = /^https:\/\/amalsholeh-s3\.imgix\.net\/content\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/i;
const FOTO_PEXELS_RE = /^https:\/\/images\.pexels\.com\/photos\/(\d{1,12})\/[A-Za-z0-9_-]+\.(?:jpe?g|png)$/i;
const MAKS_BYTE = 15 * 1024 * 1024;

export function sahFotoWeb(src: string): boolean {
  return FOTO_WEB_RE.test(src) || FOTO_PEXELS_RE.test(src);
}

/** Nama berkas untuk agen (dipakai di `fotoDipakai`). */
export function namaFotoWeb(src: string): string {
  const pexels = FOTO_PEXELS_RE.exec(src);
  if (pexels) return `pexels-${pexels[1]}.jpg`;
  return `web-${src.slice(src.lastIndexOf("/") + 1)}`;
}

/** Diambil berukuran 1600 piksel lebar, JPEG: aslinya bisa 4000 piksel dan 7 MB. */
export function alamatUnduhFotoWeb(src: string): string {
  if (FOTO_PEXELS_RE.test(src)) return `${src}?auto=compress&cs=tinysrgb&w=1600`;
  return `${src}?w=1600&q=85&fm=jpg`;
}

export class FotoWebGagal extends Error {}

export async function unduhFotoWeb(src: string, fetchImpl: typeof fetch = fetch): Promise<Uint8Array> {
  if (!sahFotoWeb(src)) throw new FotoWebGagal("Alamat foto tidak diizinkan");
  const r = await fetchImpl(alamatUnduhFotoWeb(src), {
    headers: { "User-Agent": "Difund/1.0" },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new FotoWebGagal(`Foto tidak bisa diambil (HTTP ${r.status})`);
  const panjang = Number(r.headers.get("content-length") ?? "0");
  if (panjang > MAKS_BYTE) throw new FotoWebGagal("Foto terlalu besar");
  const data = new Uint8Array(await r.arrayBuffer());
  if (data.byteLength > MAKS_BYTE) throw new FotoWebGagal("Foto terlalu besar");
  return data;
}
