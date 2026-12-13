import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../../../lib/agen/body";
import { UsulanDitolak, buatUsulan, parseUsulan } from "../../../../../../lib/aksi/usulan";
import { AksiDitolak } from "../../../../../../lib/aksi/validasi";
import { MetaApiError } from "../../../../../../lib/meta/graph";
import { sisaBudgetDari } from "../../../../../../lib/program/budget";
import { errorResponse } from "../../../../../../lib/pull/errors";
import { safeMessage } from "../../../../../../lib/safeMessage";
import { createKerjaRepo } from "../../../../../../lib/tugas/createRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/** Galat Meta → 502 "Meta: <pesan>" (tanpa awalan "Meta API: " ganda). */
const galatMeta = (err: MetaApiError): Response =>
  bad(`Meta: ${safeMessage(err).replace(/^Meta API: /, "")}`, 502);

/**
 * Usulan aksi dari pemantauan iklan: tugas `menunggu persetujuan` dan aksinya, tanpa keputusan.
 * Rute ini hanya membaca Meta (GET); Meta baru diubah setelah pemilik menyetujui di kartu.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const body = await bacaBodyJson(request);
  if (!body.ok) return body.response;

  try {
    const { id } = await params;
    const parsed = parseUsulan(body.value);
    if (!parsed.ok) return bad(parsed.error);
    const repos = await createKerjaRepo();
    const program = await repos.config.getProgram(id);
    if (!program) return bad("Program tidak ditemukan", 404);
    const hasil = await buatUsulan(
      {
        konten: repos.konten,
        tugas: repos.tugas,
        config: repos.config,
        fetchImpl: fetch,
        sisaBudget: sisaBudgetDari(repos.sheets),
        repos,
      },
      program,
      parsed.data,
    );
    return NextResponse.json(hasil, { status: 201 });
  } catch (err) {
    if (err instanceof UsulanDitolak) return bad(err.message, err.status);
    if (err instanceof AksiDitolak) return bad(err.message, 400);
    if (err instanceof MetaApiError) return galatMeta(err);
    return errorResponse(err);
  }
}
