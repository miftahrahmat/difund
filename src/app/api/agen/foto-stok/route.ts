import { NextResponse } from "next/server";
import { z } from "zod";
import { agentGuard } from "../../../../lib/agen/auth";
import { buatTautanFotoWeb } from "../../../../lib/drive/tautan";
import { getEnv } from "../../../../lib/env";
import { cariPexels, LISENSI_PEXELS, ORIENTASI, PexelsGagal } from "../../../../lib/foto/pexels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const query = z.object({
  q: z.string().trim().min(2, "Parameter q wajib diisi (2–100 karakter)").max(100, "Parameter q maksimal 100 karakter"),
  orientasi: z.enum(ORIENTASI, { message: "orientasi harus landscape, portrait, atau square" }).optional(),
});

export async function GET(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  const parsed = query.safeParse({ q: params.get("q") ?? "", orientasi: params.get("orientasi") ?? undefined });
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Parameter tidak valid" }, { status: 400 });
  }
  const apiKey = getEnv().PEXELS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Pencarian foto stok belum aktif: PEXELS_API_KEY belum diisi di Difund" },
      { status: 503 },
    );
  }
  try {
    const hasil = await cariPexels(parsed.data.q, { apiKey, orientasi: parsed.data.orientasi });
    return NextResponse.json({
      foto: hasil.map(({ src, ...x }) => ({ ...x, url: buatTautanFotoWeb(src) })),
      lisensi: LISENSI_PEXELS,
    });
  } catch (err) {
    const pesan = err instanceof PexelsGagal ? err.message : "Pencarian foto stok sedang tidak bisa dipakai";
    return NextResponse.json({ error: pesan }, { status: 502 });
  }
}
