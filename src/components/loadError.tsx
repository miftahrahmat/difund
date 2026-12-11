import { GoogleNotConnectedError } from "../lib/google/client";
import { safeMessage } from "../lib/safeMessage";
import { ErrorBox } from "./ErrorBox";
import { GoogleBanner } from "./GoogleBanner";

/** Tampilan standar untuk kegagalan memuat data halaman. */
export function LoadError({ error }: { error: unknown }) {
  if (error instanceof GoogleNotConnectedError) return <GoogleBanner />;
  const msg = safeMessage(error);
  return <ErrorBox>Gagal memuat data: {msg}</ErrorBox>;
}
