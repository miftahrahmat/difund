import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../../../lib/agen/body";
import { MetaApiError } from "../../../../../../lib/meta/graph";
import { GalatTulisMeta, PerubahanDitolak, jalankanPerubahan, parsePermintaanPerubahan } from "../../../../../../lib/perubahan/jalankan";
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

/** Perubahan langsung agen pada program ini; `?sejak=yyyy-mm-dd` (inklusif). Terbaru dulu. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const sejak = new URL(request.url).searchParams.get("sejak");
    if (sejak !== null && !/^\d{4}-\d{2}-\d{2}$/.test(sejak)) return bad("sejak harus berformat yyyy-mm-dd");
    const repos = await createKerjaRepo();
    if (!(await repos.config.getProgram(id))) return bad("Program tidak ditemukan", 404);
    const perubahan = await repos.perubahan.list({ programId: id, ...(sejak ? { sejak } : {}) });
    return NextResponse.json({ perubahan });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Jeda iklan atau ubah anggaran ±20% langsung di Meta; semua batas diperiksa Difund sebelum menulis. */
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
    const parsed = parsePermintaanPerubahan(body.value);
    if (!parsed.ok) return bad(parsed.error);
    const repos = await createKerjaRepo();
    const program = await repos.config.getProgram(id);
    if (!program) return bad("Program tidak ditemukan", 404);
    const perubahan = await jalankanPerubahan(
      {
        config: repos.config,
        perubahan: repos.perubahan,
        aksi: repos.aksi,
        sisaBudget: sisaBudgetDari(repos.sheets),
        fetchImpl: fetch,
        now: () => new Date(),
      },
      program,
      parsed.data,
    );
    return NextResponse.json({ perubahan }, { status: 201 });
  } catch (err) {
    if (err instanceof PerubahanDitolak) return bad(err.message, err.status);
    if (err instanceof MetaApiError) return galatMeta(err);
    // Tulisan Meta yang hasilnya tidak jelas (jaringan, batas waktu, kode 1/2): pesannya sudah diawali "Meta: ".
    if (err instanceof GalatTulisMeta) return bad(err.message, 502);
    return errorResponse(err);
  }
}
