import { NextResponse } from "next/server";
import { z } from "zod";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../../../lib/agen/body";
import { PESAN_PRIBADI } from "../../../../../../lib/aksi/schema";
import { addDays, yesterdayJakarta } from "../../../../../../lib/dates";
import { memuatDataPribadi } from "../../../../../../lib/laporan/schema";
import { MetaApiError } from "../../../../../../lib/meta/graph";
import { susunPantau } from "../../../../../../lib/pantau/susun";
import { bacaHariSejak, sisaBudgetDari } from "../../../../../../lib/program/budget";
import { errorResponse } from "../../../../../../lib/pull/errors";
import { safeMessage } from "../../../../../../lib/safeMessage";
import { createKerjaRepo } from "../../../../../../lib/tugas/createRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/** Galat Meta → 502 "Meta: <pesan>" (tanpa awalan "Meta API: " ganda). */
const galatMeta = (err: MetaApiError): Response =>
  bad(`Meta: ${safeMessage(err).replace(/^Meta API: /, "")}`, 502);

const skema = z.object({
  ringkasan: z
    .string({ error: "Ringkasan wajib diisi" })
    .trim()
    .min(1, "Ringkasan wajib diisi")
    .max(2000, "Ringkasan maksimal 2000 karakter"),
});

/** Data pemantauan program: kampanye ACTIVE → ad set → iklan dengan angka 3/7/7 sebelumnya/sejak dibuat. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const repos = await createKerjaRepo();
    const program = await repos.config.getProgram(id);
    if (!program) return bad("Program tidak ditemukan", 404);
    const data = await susunPantau(
      {
        config: repos.config,
        perubahan: repos.perubahan,
        aksi: repos.aksi,
        sisaBudget: sisaBudgetDari(repos.sheets),
        hariSejak: (p, mulai) => bacaHariSejak(repos.sheets, p.spreadsheetId, mulai),
        fetchImpl: fetch,
        now: () => new Date(),
      },
      program,
    );
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof MetaApiError) return galatMeta(err);
    return errorResponse(err);
  }
}

/** Catat bahwa pemantauan program ini sudah berjalan: satu entri Log `pantau` berisi ringkasan agen. */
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
    const parsed = skema.safeParse(body.value);
    if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? "Data tidak valid");
    if (memuatDataPribadi(parsed.data.ringkasan)) return bad(PESAN_PRIBADI);
    const repos = await createKerjaRepo();
    if (!(await repos.config.getProgram(id))) return bad("Program tidak ditemukan", 404);
    const now = new Date();
    const hariIni = addDays(yesterdayJakarta(now), 1);
    const waktu = now.toISOString();
    await repos.config.appendLog([
      {
        waktu, jenis: "pantau", programId: id, tanggalMulai: hariIni, tanggalSelesai: hariIni,
        status: "berhasil", pesan: parsed.data.ringkasan,
      },
    ]);
    return NextResponse.json({ terakhirDipantau: waktu }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
