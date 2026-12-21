import { BerkasTidakDitemukan, MAKS_KLIP, createGoogleDriveGateway } from "../../../../../lib/drive/gateway";
import { GoogleNotConnectedError } from "../../../../../lib/google/client";
import { bacaRentang } from "../../../../../lib/drive/rentang";
import { periksaTandaVideo } from "../../../../../lib/drive/tautan";
import { errorResponse } from "../../../../../lib/pull/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MB = 1024 * 1024;
// Jenis yang boleh disajikan dan batas ukurannya; selain itu 404.
// Klip video (MP4 dan MOV) dibatasi MAKS_KLIP (200 MB); WAV dan JSON tetap 10 MB.
const BATAS: Record<string, number> = {
  "video/mp4": MAKS_KLIP,
  "video/quicktime": MAKS_KLIP,
  "audio/wav": 10 * MB,
  // Nama lain WAV yang bisa tercatat di Drive (berkas lama atau unggahan tanpa mimeType di metadata).
  "audio/x-wav": 10 * MB,
  "audio/wave": 10 * MB,
  "application/json": 10 * MB,
};
const TIDAK_ADA = () => Response.json({ error: "Berkas tidak ditemukan" }, { status: 404 });

// Tanpa sesi: tanda tangan pada tautan adalah satu-satunya otorisasi. Isi dialirkan dari Drive, tidak disimpan.
export async function GET(
  request: Request,
  ctx: { params: Promise<{ fileId: string }> },
): Promise<Response> {
  const { fileId } = await ctx.params;
  const q = new URL(request.url).searchParams;
  if (!periksaTandaVideo(fileId, q.get("exp") ?? "", q.get("sig") ?? "")) {
    return Response.json({ error: "Tautan tidak sah atau sudah kedaluwarsa" }, { status: 403 });
  }
  try {
    const gw = await createGoogleDriveGateway();
    const meta = await gw.metaBerkas(fileId);
    const batas = Object.hasOwn(BATAS, meta.mimeType) ? BATAS[meta.mimeType] : undefined;
    if (batas === undefined || meta.ukuran > batas) return TIDAK_ADA();
    const dasar = {
      "Content-Type": meta.mimeType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    };
    const r = bacaRentang(request.headers.get("range"), meta.ukuran);
    if (r.jenis === "tidak-terpenuhi") {
      return new Response(null, { status: 416, headers: { ...dasar, "Content-Range": `bytes */${meta.ukuran}` } });
    }
    if (r.jenis === "sebagian") {
      const aliran = await gw.aliranBerkas(fileId, { awal: r.awal, akhir: r.akhir });
      return new Response(aliran, {
        status: 206,
        headers: {
          ...dasar,
          "Content-Range": `bytes ${r.awal}-${r.akhir}/${meta.ukuran}`,
          "Content-Length": String(r.akhir - r.awal + 1),
        },
      });
    }
    const aliran = await gw.aliranBerkas(fileId);
    return new Response(aliran, { status: 200, headers: { ...dasar, "Content-Length": String(meta.ukuran) } });
  } catch (err) {
    if (err instanceof BerkasTidakDitemukan) return TIDAK_ADA();
    // Rute publik: jangan bocorkan petunjuk login.
    if (err instanceof GoogleNotConnectedError) {
      return Response.json({ error: "Berkas sedang tidak bisa diambil" }, { status: 503 });
    }
    return errorResponse(err);
  }
}
