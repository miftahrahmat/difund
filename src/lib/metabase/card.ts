import { getEnv } from "../env";
import { fetchWithRetry } from "../fetchRetry";
import type { ISODate } from "../dates";

export type DailyWeb = {
  date: ISODate;
  isiForm: number;
  transaksi: number;
  donaturBaru: number;
  raihanDonasi: number;
};

export class MetabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MetabaseError";
  }
}

const REQUIRED_COLUMNS = [
  "tanggal",
  "isi_form",
  "transaksi",
  "donatur_baru",
  "raihan_donasi",
] as const;

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function param(
  type: string,
  tag: string,
  value: string,
): { type: string; target: unknown; value: string } {
  return { type, target: ["variable", ["template-tag", tag]], value };
}

export async function fetchDailyWeb(
  args: {
    cardId: number;
    programParam: string;
    since: ISODate;
    until: ISODate;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<DailyWeb[]> {
  const env = getEnv();
  const base = env.METABASE_URL.replace(/\/+$/, "");
  const parameters = [
    param("date/single", "tanggal_mulai", args.since),
    param("date/single", "tanggal_selesai", args.until),
  ];
  if (args.programParam) {
    parameters.push(param("category", "program", args.programParam));
  }

  const res = await fetchWithRetry(fetchImpl, `${base}/api/card/${args.cardId}/query/json`, {
    method: "POST",
    headers: {
      "x-api-key": env.METABASE_API_KEY,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ parameters: JSON.stringify(parameters) }).toString(),
  });

  if (res.status === 401 || res.status === 403) {
    throw new MetabaseError("API key Metabase ditolak");
  }
  if (!res.ok) {
    throw new MetabaseError(`Metabase: permintaan gagal (HTTP ${res.status})`);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new MetabaseError("Metabase: respons bukan JSON yang valid");
  }
  if (!Array.isArray(body)) {
    throw new MetabaseError("Metabase: respons bukan array baris");
  }

  const byDate = new Map<string, DailyWeb>();
  for (const raw of body) {
    const r = (raw ?? {}) as Record<string, unknown>;
    for (const col of REQUIRED_COLUMNS) {
      if (!(col in r)) {
        throw new MetabaseError(`Metabase: kolom '${col}' tidak ada di hasil question`);
      }
    }
    const rawDate = String(r.tanggal ?? "").trim();
    if (!rawDate) continue;
    if (!/^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
      throw new MetabaseError("Metabase: kolom 'tanggal' harus berformat YYYY-MM-DD");
    }
    const date = rawDate.slice(0, 10);
    const cur =
      byDate.get(date) ??
      { date, isiForm: 0, transaksi: 0, donaturBaru: 0, raihanDonasi: 0 };
    cur.isiForm += num(r.isi_form);
    cur.transaksi += num(r.transaksi);
    cur.donaturBaru += num(r.donatur_baru);
    cur.raihanDonasi += num(r.raihan_donasi);
    byDate.set(date, cur);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
