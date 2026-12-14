import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { TREK_MUSIK } from "../../../../../../lib/konten/musik";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  const { id } = await params;
  // Jalur hanya berasal dari daftar TREK_MUSIK, tidak pernah dari input pengguna.
  const trek = TREK_MUSIK.find((t) => t.id === id);
  if (!trek) return NextResponse.json({ error: "Musik tidak ditemukan" }, { status: 404 });
  let isi: Buffer;
  try {
    isi = await readFile(path.join(process.cwd(), "aset-agen/musik", trek.berkas));
  } catch {
    return NextResponse.json({ error: "Berkas musik tidak ada di server" }, { status: 404 });
  }
  return new Response(new Uint8Array(isi), {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(isi.length),
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
