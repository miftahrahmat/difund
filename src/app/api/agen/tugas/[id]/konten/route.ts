import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../../lib/agen/auth";
import { bacaBodyJson } from "../../../../../../lib/agen/body";
import { createGoogleDriveGateway } from "../../../../../../lib/drive/gateway";
import { buatTautanBerkas, buatTautanVideo } from "../../../../../../lib/drive/tautan";
import { parseKontenAgen } from "../../../../../../lib/konten/schema";
import { simpanKonten } from "../../../../../../lib/konten/simpan";
import { KontenDitolak } from "../../../../../../lib/konten/unduh";
import { errorResponse } from "../../../../../../lib/pull/errors";
import { AlurTidakBoleh } from "../../../../../../lib/tugas/alur";
import { createKerjaRepo } from "../../../../../../lib/tugas/createRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Sampai 4 gambar base64 (maks 8 MB tiap gambar) ditambah teks. */
const MAKS_BODY_KONTEN = 48_000_000;

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const { tugas, konten } = await createKerjaRepo();
    if (!(await tugas.get(id))) return bad("Tugas tidak ditemukan", 404);
    const daftar = (await konten.list({ tugasId: id })).sort((a, b) =>
      a.dibuat < b.dibuat ? 1 : a.dibuat > b.dibuat ? -1 : b.versi - a.versi,
    );
    return NextResponse.json({
      konten: daftar.map((k) =>
        k.media === "video"
          ? {
              ...k,
              url: buatTautanVideo(k.driveFileId),
              // Sampul JPEG dilayani rute gambar; rute video hanya mp4/wav/json.
              urlSampul: buatTautanBerkas(k.sampulFileId),
              urlNarasi: buatTautanVideo(k.narasiFileId),
              urlKata: buatTautanVideo(k.kataFileId),
            }
          : { ...k, url: buatTautanBerkas(k.driveFileId) },
      ),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;

  const body = await bacaBodyJson(request, MAKS_BODY_KONTEN);
  if (!body.ok) return body.response;
  const parsed = parseKontenAgen(body.value);
  if (!parsed.ok) return bad(parsed.error);

  try {
    const { id } = await params;
    const repos = await createKerjaRepo();
    const drive = await createGoogleDriveGateway();
    const hasil = await simpanKonten({ repos, drive }, id, parsed.data);
    if (!hasil) return bad("Tugas tidak ditemukan", 404);
    return NextResponse.json(hasil, { status: 201 });
  } catch (err) {
    if (err instanceof KontenDitolak) return bad(err.message, 400);
    if (err instanceof AlurTidakBoleh) return bad(err.message, 409);
    return errorResponse(err);
  }
}
