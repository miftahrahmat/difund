import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../../lib/agen/body";
import { errorResponse } from "../../../../../lib/pull/errors";
import { AlurTidakBoleh, ubahTugasAgen } from "../../../../../lib/tugas/alur";
import { createKerjaRepo } from "../../../../../lib/tugas/createRepo";
import { parseUbahTugasAgen } from "../../../../../lib/tugas/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  try {
    const { id } = await params;
    const { tugas, keputusan, riwayat } = await createKerjaRepo();
    const t = await tugas.get(id);
    if (!t) return bad("Tugas tidak ditemukan", 404);
    const [subTugas, k, r] = await Promise.all([
      tugas.list({ indukId: id }),
      keputusan.get(t.keputusanId),
      riwayat.list({ objekId: [id] }),
    ]);
    return NextResponse.json({
      tugas: t,
      subTugas,
      keputusan: k,
      riwayat: r,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const body = await bacaBodyJson(request);
  if (!body.ok) return body.response;
  const parsed = parseUbahTugasAgen(body.value);
  if (!parsed.ok) return bad(parsed.error);

  try {
    const { id } = await params;
    const repos = await createKerjaRepo();
    const hasil = await ubahTugasAgen(repos, id, parsed.data);
    if (!hasil) return bad("Tugas tidak ditemukan", 404);
    return NextResponse.json({ tugas: hasil });
  } catch (err) {
    if (err instanceof AlurTidakBoleh) return bad(err.message, 409);
    return errorResponse(err);
  }
}
