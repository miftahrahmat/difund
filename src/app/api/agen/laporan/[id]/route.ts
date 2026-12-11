import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../../lib/agen/body";
import { createLaporanRepo } from "../../../../../lib/laporan/createRepo";
import { LaporanTidakBoleh } from "../../../../../lib/laporan/repo";
import { parseLaporanUbah } from "../../../../../lib/laporan/schema";
import { errorResponse } from "../../../../../lib/pull/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const body = await bacaBodyJson(request);
  if (!body.ok) return body.response;
  const parsed = parseLaporanUbah(body.value);
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const { id } = await params;
    const { laporan } = await createLaporanRepo();
    const hasil = await laporan.update(id, parsed.data, "agen");
    if (!hasil)
      return NextResponse.json(
        { error: "Laporan tidak ditemukan" },
        { status: 404 },
      );
    return NextResponse.json({ laporan: hasil });
  } catch (err) {
    if (err instanceof LaporanTidakBoleh) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return errorResponse(err);
  }
}
