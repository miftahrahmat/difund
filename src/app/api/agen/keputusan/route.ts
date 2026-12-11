import { NextResponse } from "next/server";
import { agentGuard } from "../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../lib/agen/body";
import { errorResponse } from "../../../../lib/pull/errors";
import { AlurTidakBoleh, usulkanKeputusan } from "../../../../lib/tugas/alur";
import { createKerjaRepo } from "../../../../lib/tugas/createRepo";
import { parseKeputusanAgen } from "../../../../lib/tugas/schema";
import {
  KEPUTUSAN_STATUS,
  type KeputusanStatus,
} from "../../../../lib/tugas/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });

export async function GET(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const p = new URL(request.url).searchParams;
  const status = p.get("status") || undefined;
  if (
    status !== undefined &&
    !(KEPUTUSAN_STATUS as readonly string[]).includes(status)
  ) {
    return bad("Status tidak dikenal");
  }
  try {
    const { keputusan } = await createKerjaRepo();
    const hasil = await keputusan.list({
      rapatId: p.get("rapat") || undefined,
      status: status as KeputusanStatus | undefined,
      programId: p.get("program") || undefined,
    });
    return NextResponse.json({ keputusan: hasil });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const body = await bacaBodyJson(request);
  if (!body.ok) return body.response;
  const parsed = parseKeputusanAgen(body.value);
  if (!parsed.ok) return bad(parsed.error);

  try {
    const repos = await createKerjaRepo();
    const programs = await repos.config.listPrograms();
    if (!programs.some((x) => x.id === parsed.data.programId)) {
      return bad("Program tidak ditemukan", 404);
    }
    if (
      parsed.data.laporanId &&
      !(await repos.laporan.get(parsed.data.laporanId))
    ) {
      return bad("Laporan tidak ditemukan", 404);
    }
    const dibuat = await usulkanKeputusan(repos, parsed.data);
    return NextResponse.json({ keputusan: dibuat }, { status: 201 });
  } catch (err) {
    if (err instanceof AlurTidakBoleh) return bad(err.message, 409);
    return errorResponse(err);
  }
}
