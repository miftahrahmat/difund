import { BerkasTidakDitemukan, createGoogleDriveGateway } from "../../../../lib/drive/gateway";
import { jenisGambar } from "../../../../lib/drive/gambar";
import { GoogleNotConnectedError } from "../../../../lib/google/client";
import { periksaTanda } from "../../../../lib/drive/tautan";
import { errorResponse } from "../../../../lib/pull/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BOLEH = new Set(["image/png", "image/jpeg", "image/webp"]);
const TIDAK_ADA = () => Response.json({ error: "Berkas tidak ditemukan" }, { status: 404 });

// Tanpa sesi: tanda tangan pada tautan adalah satu-satunya otorisasi.
export async function GET(
  request: Request,
  ctx: { params: Promise<{ fileId: string }> },
): Promise<Response> {
  const { fileId } = await ctx.params;
  const q = new URL(request.url).searchParams;
  if (!periksaTanda(fileId, q.get("exp") ?? "", q.get("sig") ?? "")) {
    return Response.json({ error: "Tautan tidak sah atau sudah kedaluwarsa" }, { status: 403 });
  }
  try {
    const gw = await createGoogleDriveGateway();
    const b = await gw.unduh(fileId);
    if (!BOLEH.has(b.mimeType)) return TIDAK_ADA();
    const jenis = jenisGambar(b.data);
    if (!jenis) return TIDAK_ADA();
    return new Response(new Uint8Array(b.data), {
      headers: {
        "Content-Type": jenis,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof BerkasTidakDitemukan) return TIDAK_ADA();
    // Rute publik: jangan bocorkan petunjuk login.
    if (err instanceof GoogleNotConnectedError) {
      return Response.json({ error: "Berkas sedang tidak bisa diambil" }, { status: 503 });
    }
    return errorResponse(err);
  }
}
