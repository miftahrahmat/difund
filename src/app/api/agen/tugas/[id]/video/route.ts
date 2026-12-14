import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { bacaMultipart } from "../../../../../../lib/agen/multipart";
import { createGoogleDriveGateway } from "../../../../../../lib/drive/gateway";
import { KontenDitolak } from "../../../../../../lib/konten/unduh";
import { BATAS_BERKAS_VIDEO, parseDataVideo, simpanVideo } from "../../../../../../lib/konten/video";
import { errorResponse } from "../../../../../../lib/pull/errors";
import { AlurTidakBoleh } from "../../../../../../lib/tugas/alur";
import { createKerjaRepo } from "../../../../../../lib/tugas/createRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Seluruh body multipart: video 50 MB ditambah sampul, narasi, kata dan data. */
const MAKS_BODY_VIDEO = 54 * 1024 * 1024;

/** Bagian data adalah JSON kecil (teks dan daftar foto). */
const MAKS_DATA = 100_000;

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  // Body dibaca sambil mengalir: tiap berkas dibatasi saat datang dan disimpan sekali di memori.
  const form = await bacaMultipart(request, { maksBody: MAKS_BODY_VIDEO, berkas: BATAS_BERKAS_VIDEO, maksTeks: MAKS_DATA });
  if (!form.ok) return form.response;

  const berkas: Record<string, Buffer> = {};
  for (const nama of ["video", "sampul", "narasi", "kataAsli"]) {
    const b = form.berkas.get(nama);
    if (!b) return bad(form.teks.has(nama) ? `Bagian ${nama} wajib berupa berkas` : `Bagian ${nama} wajib ada`);
    berkas[nama] = b;
  }
  const dataMentah = form.teks.get("data");
  if (dataMentah === undefined) {
    return bad(form.berkasLain.has("data") ? "Bagian data wajib berupa teks JSON" : "Bagian data wajib ada");
  }
  let json: unknown;
  try {
    json = JSON.parse(dataMentah);
  } catch {
    return bad("Bagian data harus JSON");
  }
  const parsed = parseDataVideo(json);
  if (!parsed.ok) return bad(parsed.error);

  try {
    const { id } = await params;
    const repos = await createKerjaRepo();
    const drive = await createGoogleDriveGateway();
    const hasil = await simpanVideo({ repos, drive }, id, {
      video: berkas.video,
      sampul: berkas.sampul,
      narasi: berkas.narasi,
      kataAsli: berkas.kataAsli,
      data: parsed.data,
    });
    if (!hasil) return bad("Tugas tidak ditemukan", 404);
    return NextResponse.json(hasil, { status: 201 });
  } catch (err) {
    if (err instanceof KontenDitolak) return bad(err.message, 400);
    if (err instanceof AlurTidakBoleh) return bad(err.message, 409);
    return errorResponse(err);
  }
}
