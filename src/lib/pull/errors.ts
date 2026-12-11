import { NextResponse } from "next/server";
import { GoogleNotConnectedError } from "../google/client";
import { safeMessage } from "../safeMessage";

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof GoogleNotConnectedError) {
    return NextResponse.json(
      { error: "Akun Google belum tersambung. Login ulang di dashboard." },
      { status: 409 },
    );
  }
  const message = safeMessage(err);
  return NextResponse.json({ error: `Terjadi kesalahan: ${message}` }, { status: 500 });
}
