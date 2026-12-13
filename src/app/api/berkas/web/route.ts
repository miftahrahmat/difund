import { jenisGambar } from "../../../../lib/drive/gambar";
import { periksaTandaFotoWeb } from "../../../../lib/drive/tautan";
import { FotoWebGagal, sahFotoWeb, unduhFotoWeb } from "../../../../lib/program/fotoWeb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tanpa sesi: tanda tangan pada tautan adalah satu-satunya otorisasi, dan hanya CDN konten amalsholeh dan foto Pixabay yang diambil.
export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const src = q.get("u") ?? "";
  if (!sahFotoWeb(src) || !periksaTandaFotoWeb(src, q.get("exp") ?? "", q.get("sig") ?? "")) {
    return Response.json({ error: "Tautan tidak sah atau sudah kedaluwarsa" }, { status: 403 });
  }
  try {
    const data = await unduhFotoWeb(src);
    const jenis = jenisGambar(Buffer.from(data));
    if (!jenis) return Response.json({ error: "Berkas bukan gambar" }, { status: 502 });
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": jenis, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch (err) {
    const pesan = err instanceof FotoWebGagal ? err.message : "Foto sedang tidak bisa diambil";
    return Response.json({ error: pesan }, { status: 502 });
  }
}
