import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../lib/agen/auth";
import { TREK_MUSIK } from "../../../../../lib/konten/musik";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  // Nama berkas di disk tidak perlu diketahui agen.
  return NextResponse.json({ musik: TREK_MUSIK.map((t) => ({ id: t.id, judul: t.judul, suasana: t.suasana, sumber: t.sumber, lisensi: t.lisensi, diperiksa: t.diperiksa, sedihMulai: t.sedihMulai, harapanMulai: t.harapanMulai })) });
}
