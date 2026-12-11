import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getEnv } from "../../../../lib/env";
import { createPullDeps } from "../../../../lib/pull/deps";
import { errorResponse } from "../../../../lib/pull/errors";
import { runPull } from "../../../../lib/pull/runPull";

export const runtime = "nodejs";
export const maxDuration = 300;

function bearerOk(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

export async function POST(request: Request): Promise<Response> {
  if (!bearerOk(request.headers.get("authorization"), getEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  }
  try {
    const deps = await createPullDeps();
    const results = await runPull({ mode: "terjadwal" }, deps);
    return NextResponse.json({ results });
  } catch (err) {
    return errorResponse(err);
  }
}
