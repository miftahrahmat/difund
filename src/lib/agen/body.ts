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

export type HasilBodyBiner =
  | { ok: true; data: Buffer }
  | { ok: false; response: Response };

/** Baca body mentah dengan batas ukuran; berhenti dan membatalkan aliran begitu batas terlewati. */
export async function bacaBodyTerbatas(request: Request, maks: number): Promise<HasilBodyBiner> {
  const tooBig = () => ({
    ok: false as const,
    response: NextResponse.json({ error: "Body terlalu besar" }, { status: 413 }),
  });
  const len = Number(request.headers.get("content-length"));
  if (Number.isFinite(len) && len > maks) return tooBig();
  if (!request.body) return { ok: true, data: Buffer.alloc(0) };
  const reader = request.body.getReader();
  const potongan: Uint8Array[] = [];
  let jumlah = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    jumlah += value.byteLength;
    if (jumlah > maks) {
      await reader.cancel().catch(() => undefined);
      return tooBig();
    }
    potongan.push(value);
  }
  return { ok: true, data: Buffer.concat(potongan) };
}
