import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../../../lib/agen/body";
import { kunciAktif } from "../../../../../../lib/aksi/jalankan";
import { parseAksiAgen } from "../../../../../../lib/aksi/schema";
import { jenisMeta } from "../../../../../../lib/aksi/types";
import { AksiDitolak, validasiAksi } from "../../../../../../lib/aksi/validasi";
import { sisaBudgetDari } from "../../../../../../lib/program/budget";
import { MetaApiError } from "../../../../../../lib/meta/graph";
import { errorResponse } from "../../../../../../lib/pull/errors";
import { safeMessage } from "../../../../../../lib/safeMessage";
import { createKerjaRepo } from "../../../../../../lib/tugas/createRepo";
import { statusAktif } from "../../../../../../lib/tugas/status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/** Galat Meta → 502 "Meta: <pesan>" (tanpa awalan "Meta API: " ganda). */
const galatMeta = (err: MetaApiError): Response =>
  bad(`Meta: ${safeMessage(err).replace(/^Meta API: /, "")}`, 502);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const { tugas, aksi } = await createKerjaRepo();
    if (!(await tugas.get(id))) return bad("Tugas tidak ditemukan", 404);
    return NextResponse.json({ aksi: await aksi.getByTugas(id) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Simpan rencana aksi Meta. Rute ini hanya membaca Meta (GET); tidak ada yang diubah di Meta. */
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
    const repos = await createKerjaRepo();
    const tugas = await repos.tugas.get(id);
    if (!tugas) return bad("Tugas tidak ditemukan", 404);
    if (!statusAktif(tugas.status)) {
      return bad("Aksi hanya bisa dikirim saat tugas antre, dikerjakan, atau revisi", 409);
    }
    if (!jenisMeta(tugas.jenis)) return bad("Tugas ini bukan tugas Meta");
    const jenisBody = (body.value as { jenis?: unknown } | null)?.jenis;
    if (jenisBody !== undefined && jenisBody !== tugas.jenis) {
      return bad(`Jenis aksi harus sama dengan jenis tugas (${tugas.jenis})`);
    }
    const parsed = parseAksiAgen(tugas.jenis, body.value);
    if (!parsed.ok) return bad(parsed.error);

    const lama = await repos.aksi.getByTugas(id);
    if (lama?.status === "disiapkan") return bad("Iklan sudah disiapkan di Meta; tunggu keputusan pemilik", 409);
    if (lama && kunciAktif(lama, new Date())) return bad("Sedang diproses, tunggu sebentar", 409);

    const program = await repos.config.getProgram(tugas.programId);
    if (!program) return bad("Program tugas tidak ditemukan", 404);

    const rincian = await validasiAksi(
      { konten: repos.konten, tugas: repos.tugas, config: repos.config, fetchImpl: fetch, sisaBudget: sisaBudgetDari(repos.sheets) },
      tugas,
      program,
      parsed.data,
    );
    const aksi = await repos.aksi.simpanRencana({
      tugasId: tugas.id,
      programId: tugas.programId,
      jenis: tugas.jenis,
      rincian,
    });
    return NextResponse.json({ aksi }, { status: 201 });
  } catch (err) {
    if (err instanceof AksiDitolak) return bad(err.message, 400);
    if (err instanceof MetaApiError) return galatMeta(err);
    return errorResponse(err);
  }
}
