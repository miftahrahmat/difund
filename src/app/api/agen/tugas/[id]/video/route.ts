import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { bacaBodyTerbatas } from "../../../../../../lib/agen/body";
import { createGoogleDriveGateway } from "../../../../../../lib/drive/gateway";
import { KontenDitolak } from "../../../../../../lib/konten/unduh";
import { parseDataVideo, simpanVideo } from "../../../../../../lib/konten/video";
import { errorResponse } from "../../../../../../lib/pull/errors";
import { AlurTidakBoleh } from "../../../../../../lib/tugas/alur";
import { createKerjaRepo } from "../../../../../../lib/tugas/createRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Seluruh body multipart: video 50 MB ditambah sampul, narasi, kata dan data. */
const MAKS_BODY_VIDEO = 54 * 1024 * 1024;

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

async function bagianBerkas(form: FormData, nama: string): Promise<Buffer | string> {
  const v = form.get(nama);
  if (v === null) return `Bagian ${nama} wajib ada`;
  if (typeof v === "string") return `Bagian ${nama} wajib berupa berkas`;
  return Buffer.from(await v.arrayBuffer());
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const body = await bacaBodyTerbatas(request, MAKS_BODY_VIDEO);
  if (!body.ok) return body.response;

  let form: FormData;
  try {
    form = await new Response(new Uint8Array(body.data), {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    return bad("Body harus multipart/form-data");
  }

  const berkas: Record<string, Buffer> = {};
  for (const nama of ["video", "sampul", "narasi", "kataAsli"]) {
    const b = await bagianBerkas(form, nama);
    if (typeof b === "string") return bad(b);
    berkas[nama] = b;
  }
  const dataMentah = form.get("data");
  if (dataMentah === null) return bad("Bagian data wajib ada");
  if (typeof dataMentah !== "string") return bad("Bagian data wajib berupa teks JSON");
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
