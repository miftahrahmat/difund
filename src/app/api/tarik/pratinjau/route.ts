import { NextResponse } from "next/server";
import { createPullDeps } from "../../../../lib/pull/deps";
import { errorResponse } from "../../../../lib/pull/errors";
import { guardManual } from "../../../../lib/pull/http";
import { previewPull } from "../../../../lib/pull/runPull";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request): Promise<Response> {
  const guard = await guardManual(request);
  if ("response" in guard) return guard.response;
  try {
    const deps = await createPullDeps();
    const preview = await previewPull({ mode: "manual", ...guard.body }, deps);
    return NextResponse.json({ preview });
  } catch (err) {
    return errorResponse(err);
  }
}
