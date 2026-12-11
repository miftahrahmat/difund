import { NextResponse } from "next/server";
import { createPullDeps } from "../../../lib/pull/deps";
import { errorResponse } from "../../../lib/pull/errors";
import { guardManual } from "../../../lib/pull/http";
import { runPull } from "../../../lib/pull/runPull";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request): Promise<Response> {
  const guard = await guardManual(request);
  if ("response" in guard) return guard.response;
  try {
    const deps = await createPullDeps();
    const results = await runPull({ mode: "manual", ...guard.body }, deps);
    return NextResponse.json({ results });
  } catch (err) {
    return errorResponse(err);
  }
}
