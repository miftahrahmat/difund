import { NextResponse } from "next/server";
import { agentGuard } from "../../../../lib/agen/auth";
import { createSheetsContext } from "../../../../lib/config/createRepo";
import { errorResponse } from "../../../../lib/pull/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  try {
    const { repo } = await createSheetsContext();
    const [programs, kampanye] = await Promise.all([
      repo.listPrograms(),
      repo.listKampanye(),
    ]);
    return NextResponse.json({
      program: programs.map((p) => ({
        id: p.id,
        nama: p.nama,
        aktif: p.aktif,
        metaResultActionType: p.metaResultActionType,
        kampanye: kampanye
          .filter((k) => k.programId === p.id)
          .map((k) => ({ id: k.metaCampaignId, nama: k.nama })),
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
