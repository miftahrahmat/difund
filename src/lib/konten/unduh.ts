import { jenisGambar, ukuranGambar } from "../drive/gambar";
import type { UkuranKonten } from "./types";

export class KontenDitolak extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KontenDitolak";
  }
}

const MAKS_BYTE = 8 * 1024 * 1024;
const HOST = "export-download.canva.com";

export async function unduhEkspor(
  url: string,
  ukuran: UkuranKonten,
  fetchImpl: typeof fetch = fetch,
): Promise<{ data: Buffer; ext: "png" | "jpg"; mimeType: string }> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new KontenDitolak("Hanya tautan ekspor Canva (export-download.canva.com) yang diterima");
  }
  if (u.protocol !== "https:" || u.hostname !== HOST || u.port !== "" || u.username !== "" || u.password !== "") {
    throw new KontenDitolak("Hanya tautan ekspor Canva (export-download.canva.com) yang diterima");
  }

  let res: Response;
  try {
    res = await fetchImpl(u.toString(), { redirect: "manual", signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new KontenDitolak("Tautan ekspor Canva tidak bisa diunduh. Ekspor ulang desainnya lalu kirim tautan baru.");
  }
  if (res.status !== 200) {
    throw new KontenDitolak(
      `Tautan ekspor Canva tidak bisa diunduh (${res.status}). Ekspor ulang desainnya lalu kirim tautan baru.`,
    );
  }
  const panjang = Number(res.headers.get("content-length") ?? "");
  if (Number.isFinite(panjang) && panjang > MAKS_BYTE) throw new KontenDitolak("Gambar lebih dari 8 MB");

  const bagian: Buffer[] = [];
  let total = 0;
  try {
    if (res.body) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAKS_BYTE) {
          await reader.cancel().catch(() => undefined);
          throw new KontenDitolak("Gambar lebih dari 8 MB");
        }
        bagian.push(Buffer.from(value));
      }
    }
  } catch (err) {
    if (err instanceof KontenDitolak) throw err;
    throw new KontenDitolak("Tautan ekspor Canva tidak bisa diunduh. Ekspor ulang desainnya lalu kirim tautan baru.");
  }
  const data = Buffer.concat(bagian);

  const jenis = jenisGambar(data);
  if (jenis !== "image/png" && jenis !== "image/jpeg") {
    throw new KontenDitolak("Berkas dari Canva bukan PNG atau JPEG");
  }
  const dim = ukuranGambar(data);
  const nyata = dim ? `${dim.lebar}x${dim.tinggi}` : "";
  if (nyata !== ukuran) {
    throw new KontenDitolak(
      `Ukuran gambar ${dim ? `${dim.lebar}×${dim.tinggi}` : "tidak terbaca"} tidak sesuai ${ukuran}`,
    );
  }
  return { data, ext: jenis === "image/png" ? "png" : "jpg", mimeType: jenis };
}
