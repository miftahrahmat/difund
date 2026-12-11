export const RETRY_DELAY_MS = 2000;

const transient = (status: number): boolean => status === 429 || status >= 500;

/**
 * fetch dengan satu kali ulang setelah ~2 detik untuk HTTP 429 dan 5xx (gangguan
 * sementara). 4xx lain tidak diulang. Respons kedua dikembalikan apa adanya.
 */
export async function fetchWithRetry(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  delayMs: number = RETRY_DELAY_MS,
): Promise<Response> {
  const res = await fetchImpl(url, init);
  if (!transient(res.status)) return res;
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return fetchImpl(url, init);
}
