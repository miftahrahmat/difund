import { NextResponse } from "next/server";

export const MAKS_BODY = 100_000;

export type HasilBody =
  | { ok: true; value: unknown }
  | { ok: false; response: Response };

/** Baca body JSON dengan batas ukuran; tidak pernah mencatat isinya. */
export async function bacaBodyJson(request: Request, maks: number = MAKS_BODY): Promise<HasilBody> {
  const tooBig = () => ({
    ok: false as const,
    response: NextResponse.json(
      { error: "Body terlalu besar" },
      { status: 413 },
    ),
  });
  const len = Number(request.headers.get("content-length"));
  if (Number.isFinite(len) && len > maks) return tooBig();
  const text = await request.text();
  if (text.length > maks) return tooBig();
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Body harus JSON" },
        { status: 400 },
      ),
    };
  }
}
