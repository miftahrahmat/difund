import { NextResponse } from "next/server";
import { bearerOk } from "../bearer";
import { getEnv } from "../env";

/** null bila boleh lanjut; selain itu Response 503 (belum aktif) atau 401. */
export function agentGuard(request: Request): Response | null {
  const token = getEnv().AGENT_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "API agen belum diaktifkan" },
      { status: 503 },
    );
  }
  if (!bearerOk(request.headers.get("authorization"), token)) {
    return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  }
  return null;
}
