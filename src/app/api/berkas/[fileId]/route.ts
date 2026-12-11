import { createGoogleDriveGateway } from "../../../../lib/drive/gateway";
import { periksaTanda } from "../../../../lib/drive/tautan";
import { errorResponse } from "../../../../lib/pull/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BOLEH = new Set(["image/png", "image/jpeg", "image/webp"]);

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
    if (!BOLEH.has(b.mimeType)) {
      return Response.json({ error: "Berkas bukan gambar yang didukung" }, { status: 404 });
    }
    return new Response(new Uint8Array(b.data), {
      headers: { "Content-Type": b.mimeType, "Cache-Control": "private, max-age=300" },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
