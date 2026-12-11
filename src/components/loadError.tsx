import { GoogleNotConnectedError } from "../lib/google/client";
import { ErrorBox } from "./ErrorBox";
import { GoogleBanner } from "./GoogleBanner";

/** Tampilan standar untuk kegagalan memuat data halaman. */
export function LoadError({ error }: { error: unknown }) {
  if (error instanceof GoogleNotConnectedError) return <GoogleBanner />;
  const msg = error instanceof Error ? error.message : "Terjadi kesalahan";
  return <ErrorBox>Gagal memuat data: {msg}</ErrorBox>;
}
