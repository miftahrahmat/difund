import { NextResponse } from "next/server";
import { GoogleNotConnectedError } from "../google/client";

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof GoogleNotConnectedError) {
    return NextResponse.json(
      { error: "Akun Google belum tersambung. Login ulang di dashboard." },
      { status: 409 },
    );
  }
  const message = err instanceof Error ? err.message : String(err);
  return NextResponse.json({ error: `Terjadi kesalahan: ${message}` }, { status: 500 });
}
