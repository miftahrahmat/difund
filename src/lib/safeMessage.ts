const HIDDEN = "[disembunyikan]";

/** Pesan error yang aman ditampilkan: tanpa query string URL dan tanpa token. */
export function safeMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/(https?:\/\/[^\s?#]+)\?\S*/g, "$1")
    .replace(/Bearer\s+\S+/g, HIDDEN)
    .replace(/ya29\.[\w-]+/g, HIDDEN)
    .replace(/EAA[A-Za-z0-9]{20,}/g, HIDDEN)
    .replace(/[A-Za-z0-9_\-+/=]{32,}/g, HIDDEN);
}
