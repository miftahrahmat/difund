import { NextResponse } from "next/server";
import { bearerOk } from "../../../../lib/bearer";
import { getEnv } from "../../../../lib/env";
import { createPullDeps } from "../../../../lib/pull/deps";
import { errorResponse } from "../../../../lib/pull/errors";
import { runPull } from "../../../../lib/pull/runPull";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request): Promise<Response> {
  if (!bearerOk(request.headers.get("authorization"), getEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  }
  try {
    const deps = await createPullDeps();
    const results = await runPull({ mode: "terjadwal" }, deps);
    // Konfigurasi tidak terbaca: tidak ada yang diproses. Balas 500 supaya
    // `curl -f` di container cron gagal dan tercatat di log-nya.
    const only = results.length === 1 ? results[0] : undefined;
    if (only?.programId === "-" && only.status === "gagal") {
      return NextResponse.json(
        { error: `Terjadi kesalahan: ${only.pesan}`, results },
        { status: 500 },
      );
    }
    return NextResponse.json({ results });
  } catch (err) {
    return errorResponse(err);
  }
}
