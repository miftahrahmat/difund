import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { createSheetsContext } from "../../../../../../lib/config/createRepo";
import { MetaApiError } from "../../../../../../lib/meta/graph";
import { bacaKampanyeProgram, bacaMataUang } from "../../../../../../lib/meta/objek";
import { errorResponse } from "../../../../../../lib/pull/errors";
import { safeMessage } from "../../../../../../lib/safeMessage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Kampanye dan ad set program di Meta (hanya baca), anggaran dalam satuan utama mata uang akun. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const { repo } = await createSheetsContext();
    const p = await repo.getProgram(id);
    if (!p) return NextResponse.json({ error: "Program tidak ditemukan" }, { status: 404 });
    const ids = (await repo.listKampanye(p.id)).map((k) => k.metaCampaignId);
    const mataUang = await bacaMataUang(p.metaAdAccountId, fetch);
    const kampanye = await bacaKampanyeProgram(p.metaAdAccountId, ids, fetch);
    return NextResponse.json({ mataUang, kampanye });
  } catch (err) {
    if (err instanceof MetaApiError) {
      return NextResponse.json(
        { error: `Meta: ${safeMessage(err).replace(/^Meta API: /, "")}` },
        { status: 502 },
      );
    }
    return errorResponse(err);
  }
}
