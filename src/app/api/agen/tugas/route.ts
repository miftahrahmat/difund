import { NextResponse } from "next/server";
import { agentGuard } from "../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../lib/agen/body";
import { errorResponse } from "../../../../lib/pull/errors";
import { AlurTidakBoleh, buatSubTugas } from "../../../../lib/tugas/alur";
import { createKerjaRepo } from "../../../../lib/tugas/createRepo";
import { parseSubTugasAgen } from "../../../../lib/tugas/schema";
import { TUGAS_STATUS, type TugasStatus } from "../../../../lib/tugas/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });

export async function GET(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const p = new URL(request.url).searchParams;
  const mentah = p.get("status") || "";
  const status = mentah === "" ? undefined : mentah.split(",");
  if (
    status !== undefined &&
    !status.every((s) => (TUGAS_STATUS as readonly string[]).includes(s))
  ) {
    return bad("Status tidak dikenal");
  }
  try {
    const { tugas } = await createKerjaRepo();
    const hasil = await tugas.list({
      status: status as TugasStatus[] | undefined,
      programId: p.get("program") || undefined,
    });
    return NextResponse.json({ tugas: hasil });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const body = await bacaBodyJson(request);
  if (!body.ok) return body.response;
  const parsed = parseSubTugasAgen(body.value);
  if (!parsed.ok) return bad(parsed.error);

  try {
    const repos = await createKerjaRepo();
    const dibuat = await buatSubTugas(repos, parsed.data);
    if (!dibuat) return bad("Tugas induk tidak ditemukan", 404);
    return NextResponse.json({ tugas: dibuat }, { status: 201 });
  } catch (err) {
    if (err instanceof AlurTidakBoleh) return bad(err.message, 409);
    return errorResponse(err);
  }
}
