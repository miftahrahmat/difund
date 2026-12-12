import { getEnv } from "../env";
import { fetchWithRetry } from "../fetchRetry";

export class MetaApiError extends Error {
  code?: number;
  subcode?: number;
  constructor(message: string, code?: number, subcode?: number) {
    super(message);
    this.name = "MetaApiError";
    this.code = code;
    this.subcode = subcode;
  }
}

/** Batas waktu satu permintaan Graph; jauh di bawah umur kunci aksi (120 detik). */
export const BATAS_WAKTU_MS = 60_000;

export type Action = { action_type?: string; value?: string };
type Page<T> = { data?: T[]; paging?: { next?: string } };

export function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function sumAction(list: Action[] | undefined, type: string): number {
  return (list ?? [])
    .filter((a) => a.action_type === type)
    .reduce((acc, a) => acc + num(a.value), 0);
}

/** Baca respons Graph: galat Meta, non-JSON, atau !ok menjadi MetaApiError. */
async function bacaRespons(res: Response): Promise<unknown> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new MetaApiError(
      `Meta API: respons tidak valid (HTTP ${res.status})`,
    );
  }
  const err = (
    body as {
      error?: { message?: string; code?: number; error_subcode?: number; error_user_title?: string; error_user_msg?: string };
    } | null
  )?.error;
  if (err) {
    // Pesan umum Meta ("Permissions error") tidak cukup untuk mencari penyebab: sertakan kode dan pesan rinci.
    const kode = err.code != null ? ` (kode ${err.code}${err.error_subcode != null ? `/${err.error_subcode}` : ""})` : "";
    const rinci = [err.error_user_title, err.error_user_msg].filter(Boolean).join(": ");
    throw new MetaApiError(
      `Meta API: ${err.message ?? "kesalahan tidak diketahui"}${kode}${rinci ? `. ${rinci}` : ""}`,
      err.code,
      err.error_subcode,
    );
  }
  if (!res.ok)
    throw new MetaApiError(`Meta API: permintaan gagal (HTTP ${res.status})`);
  return body;
}

export async function getJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const res = await fetchWithRetry(fetchImpl, url, {
    headers: { Authorization: `Bearer ${getEnv().META_ACCESS_TOKEN}` },
    signal: AbortSignal.timeout(BATAS_WAKTU_MS),
  });
  return bacaRespons(res);
}

/** POST form-urlencoded ke Graph. Tanpa retry: tulisan tidak boleh terkirim ganda. */
export async function postForm(
  path: string,
  form: Record<string, string>,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  const env = getEnv();
  const res = await fetchImpl(
    `https://graph.facebook.com/${env.META_API_VERSION}/${path}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.META_ACCESS_TOKEN}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(BATAS_WAKTU_MS),
    },
  );
  return bacaRespons(res);
}

export async function getAll<T>(url: string, fetchImpl: typeof fetch): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = url;
  while (next) {
    const page = (await getJson(next, fetchImpl)) as Page<T>;
    out.push(...(page.data ?? []));
    next = page.paging?.next;
    if (next && new URL(next).origin !== "https://graph.facebook.com") {
      throw new MetaApiError(
        "Meta API: URL halaman berikutnya tidak dipercaya",
      );
    }
  }
  return out;
}

/** URL edge akun iklan; edge kosong menunjuk objek akun itu sendiri. */
export function actUrl(
  adAccountId: string,
  edge: string,
  params: Record<string, string>,
): string {
  const q = new URLSearchParams(params);
  return `https://graph.facebook.com/${getEnv().META_API_VERSION}/act_${adAccountId}${edge ? `/${edge}` : ""}?${q}`;
}

/** URL Graph di luar akun iklan, mis. `/?ids=` atau objek tunggal. */
export function graphUrl(path: string, params: Record<string, string>): string {
  const q = new URLSearchParams(params);
  return `https://graph.facebook.com/${getEnv().META_API_VERSION}/${path}?${q}`;
}

export function campaignFilter(ids: string[], field = "campaign.id"): string {
  return JSON.stringify([{ field, operator: "IN", value: ids }]);
}
