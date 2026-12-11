import { getEnv } from "../env";
import { fetchWithRetry } from "../fetchRetry";
import type { ISODate } from "../dates";
import { safeMessage } from "../safeMessage";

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

type CardParam = { id?: unknown; type?: unknown; target?: unknown; required?: unknown };

const TAG_MULAI = "tanggal_mulai";
const TAG_SELESAI = "tanggal_selesai";
const TAG_PROGRAM = "program";

/** Nama template tag yang dituju sebuah parameter kartu, atau null. */
function tagOf(p: CardParam): string | null {
  const t = p.target;
  if (!Array.isArray(t) || t[0] !== "variable") return null;
  const ref = t[1];
  if (!Array.isArray(ref) || ref[0] !== "template-tag" || typeof ref[1] !== "string") return null;
  return ref[1];
}

/** Ambil pesan error Metabase (bila ada) dalam bentuk pendek dan aman. */
async function metabaseReason(res: Response, secret: string): Promise<string> {
  const text = await res.text().catch(() => "");
  let msg = text;
  try {
    const j = JSON.parse(text) as Record<string, unknown>;
    const m = j.message ?? j.error ?? (typeof j.errors === "object" ? JSON.stringify(j.errors) : undefined);
    if (m !== undefined) msg = String(m);
  } catch {
    // bukan JSON: pakai teks apa adanya
  }
  if (secret) msg = msg.split(secret).join("[disembunyikan]");
  msg = safeMessage(msg).replace(/\s+/g, " ").trim();
  if (!msg || /^<!doctype|^<html/i.test(msg)) return "";
  return msg.length > 200 ? `${msg.slice(0, 200)}…` : msg;
}

function httpError(prefix: string, res: Response, reason: string): MetabaseError {
  return new MetabaseError(`${prefix} (HTTP ${res.status})${reason ? `: ${reason}` : ""}`);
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
  const headers = { "x-api-key": env.METABASE_API_KEY };

  // Baca definisi question dulu: tipe parameter harus sama persis dengan yang
  // disimpan di question (mis. "string/=" atau "category"), dan variabel yang
  // dibutuhkan harus ada. Tanpa ini Metabase hanya menjawab HTTP 400.
  const cardRes = await fetchWithRetry(fetchImpl, `${base}/api/card/${args.cardId}`, {
    method: "GET",
    headers,
  });
  if (cardRes.status === 401 || cardRes.status === 403) {
    throw new MetabaseError("API key Metabase ditolak");
  }
  if (cardRes.status === 404) {
    throw new MetabaseError(`Metabase: question ${args.cardId} tidak ditemukan`);
  }
  if (!cardRes.ok) {
    throw httpError(`Metabase: gagal membaca question ${args.cardId}`, cardRes, await metabaseReason(cardRes, env.METABASE_API_KEY));
  }
  const card = (await cardRes.json().catch(() => ({}))) as { parameters?: unknown };
  const declared = new Map<string, CardParam>();
  for (const p of Array.isArray(card.parameters) ? (card.parameters as CardParam[]) : []) {
    const tag = tagOf(p ?? {});
    if (tag) declared.set(tag, p);
  }

  for (const tag of [TAG_MULAI, TAG_SELESAI]) {
    if (!declared.has(tag)) {
      throw new MetabaseError(
        `Metabase: question ${args.cardId} tidak punya variabel '${tag}' (wajib ada, tipe Date)`,
      );
    }
  }
  const progDecl = declared.get(TAG_PROGRAM);
  if (args.programParam && !progDecl) {
    throw new MetabaseError(
      `Metabase: question ${args.cardId} tidak punya variabel '${TAG_PROGRAM}', tetapi Parameter program Metabase diisi`,
    );
  }
  if (!args.programParam && progDecl?.required === true) {
    throw new MetabaseError(
      `Metabase: question ${args.cardId} mewajibkan variabel '${TAG_PROGRAM}'. Isi Parameter program Metabase di Pengaturan`,
    );
  }

  const typeOf = (tag: string, fallback: string): string => {
    const t = declared.get(tag)?.type;
    return typeof t === "string" && t ? t : fallback;
  };
  // Metabase versi baru mewajibkan `id` parameter question ikut dikirim.
  const param = (tag: string, fallback: string, value: string) => {
    const id = declared.get(tag)?.id;
    return {
      ...(typeof id === "string" && id ? { id } : {}),
      type: typeOf(tag, fallback),
      target: ["variable", ["template-tag", tag]],
      value,
    };
  };
  const parameters = [
    param(TAG_MULAI, "date/single", args.since),
    param(TAG_SELESAI, "date/single", args.until),
  ];
  if (args.programParam) {
    parameters.push(param(TAG_PROGRAM, "category", args.programParam));
  }

  const res = await fetchWithRetry(fetchImpl, `${base}/api/card/${args.cardId}/query/json`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ parameters: JSON.stringify(parameters) }).toString(),
  });

  if (res.status === 401 || res.status === 403) {
    throw new MetabaseError("API key Metabase ditolak");
  }
  if (!res.ok) {
    throw httpError("Metabase: permintaan gagal", res, await metabaseReason(res, env.METABASE_API_KEY));
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new MetabaseError("Metabase: respons bukan JSON yang valid");
  }
  if (!Array.isArray(body)) {
    const b = (body ?? {}) as Record<string, unknown>;
    const reason = b.error ?? b.message;
    if (reason !== undefined) {
      const msg = safeMessage(String(reason).split(env.METABASE_API_KEY).join("[disembunyikan]")).replace(/\s+/g, " ").trim().slice(0, 200);
      throw new MetabaseError(`Metabase: question gagal dijalankan: ${msg}`);
    }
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
