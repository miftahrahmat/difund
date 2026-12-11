export function selectionKey(ids: string[], since: string, until: string): string {
  return JSON.stringify([[...ids].sort(), since, until]);
}

export function canPull(previewKey: string | null, currentKey: string, busy: string | null): boolean {
  return previewKey !== null && previewKey === currentKey && !busy;
}

/**
 * Ambil daftar dari respons JSON. null bila tidak ada (mis. sesi berakhir dan server
 * membalas sesuatu selain JSON yang diharapkan), supaya halaman tidak crash.
 */
export function readList<T>(data: unknown, key: string): T[] | null {
  const v = (data as Record<string, unknown> | null | undefined)?.[key];
  return Array.isArray(v) ? (v as T[]) : null;
}
