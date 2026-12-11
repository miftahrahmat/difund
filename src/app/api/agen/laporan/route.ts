import { NextResponse } from "next/server";
import { agentGuard } from "../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../lib/agen/body";
import { addDays } from "../../../../lib/dates";
import { createLaporanRepo } from "../../../../lib/laporan/createRepo";
import { parseLaporanBaru } from "../../../../lib/laporan/schema";
import {
  LAPORAN_STATUS,
  type LaporanStatus,
} from "../../../../lib/laporan/types";
import { errorResponse } from "../../../../lib/pull/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });
const tanggalSah = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s;

export async function GET(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const p = new URL(request.url).searchParams;
  const status = p.get("status");
  const dari = p.get("dari");
  const sampai = p.get("sampai");
  if (
    status !== null &&
    !(LAPORAN_STATUS as readonly string[]).includes(status)
  ) {
    return bad("Status tidak dikenal");
  }
  for (const t of [dari, sampai]) {
    if (t !== null && !tanggalSah(t)) return bad("Tanggal tidak valid");
  }
  try {
    const { laporan } = await createLaporanRepo();
    const hasil = await laporan.list({
      programId: p.get("program") ?? undefined,
      status: (status ?? undefined) as LaporanStatus | undefined,
      dari: dari ?? undefined,
      sampai: sampai ?? undefined,
    });
    return NextResponse.json({ laporan: hasil });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const body = await bacaBodyJson(request);
  if (!body.ok) return body.response;
  const parsed = parseLaporanBaru(body.value);
  if (!parsed.ok) return bad(parsed.error);

  try {
    const { laporan, config } = await createLaporanRepo();
    const programs = await config.listPrograms();
    if (!programs.some((x) => x.id === parsed.data.programId)) {
      return bad("Program tidak ditemukan", 404);
    }
    const dibuat = await laporan.create(parsed.data);
    return NextResponse.json({ laporan: dibuat }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
