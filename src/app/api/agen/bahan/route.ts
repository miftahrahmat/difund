import { NextResponse } from "next/server";
import { z } from "zod";
import { loadBahanCached } from "../../../../lib/analysis/cache";
import { agentGuard } from "../../../../lib/agen/auth";
import { createSheetsContext } from "../../../../lib/config/createRepo";
import { addDays, eachDate, yesterdayJakarta } from "../../../../lib/dates";
import { errorResponse } from "../../../../lib/pull/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const tanggal = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
  .refine(
    (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s,
    "Tanggal tidak valid",
  );

const query = z.object({
  program: z.string().min(1, "Parameter program wajib diisi"),
  dari: tanggal.optional(),
  sampai: tanggal.optional(),
});

function bad(message: string): Response {
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function GET(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  const parsed = query.safeParse({
    program: params.get("program") ?? undefined,
    dari: params.get("dari") ?? undefined,
    sampai: params.get("sampai") ?? undefined,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return bad(
      issue?.path[0] === "program" && issue.code !== "too_small"
        ? "Parameter program wajib diisi"
        : (issue?.message ?? "Parameter tidak valid"),
    );
  }
  const { program: programId, dari, sampai } = parsed.data;
  if ((dari === undefined) !== (sampai === undefined)) {
    return bad("Parameter dari dan sampai harus diisi bersamaan");
  }

  const kemarin = yesterdayJakarta();
  const since = dari ?? addDays(kemarin, -29);
  const until = sampai ?? kemarin;
  if (until > kemarin) return bad("Tanggal sampai tidak boleh setelah kemarin");
  if (since > until)
    return bad("Tanggal dari tidak boleh setelah tanggal sampai");
  try {
    eachDate(since, until);
  } catch {
    return bad("Rentang maksimal 93 hari");
  }

  try {
    const { gw, repo } = await createSheetsContext();
    const program = (await repo.listPrograms()).find((p) => p.id === programId);
    if (!program) {
      return NextResponse.json(
        { error: "Program tidak ditemukan" },
        { status: 404 },
      );
    }
    const campaignIds = (await repo.listKampanye(program.id))
      .map((k) => k.metaCampaignId)
      .filter(Boolean);
    const bahan = await loadBahanCached(
      { program, campaignIds, since, until },
      { gw },
    );
    return NextResponse.json(bahan);
  } catch (err) {
    return errorResponse(err);
  }
}
