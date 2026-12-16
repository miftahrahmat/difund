import type { ISODate } from "../dates";
import type { PeriodeAnalisis } from "./periode";

export type PermintaanAnalisis = {
  program: string;
  periode: PeriodeAnalisis;
  dari: ISODate;
  sampai: ISODate;
};

export type HasilPemicu = { ok: true; sesiUrl: string | null } | { ok: false; error: string };

const API = "https://api.anthropic.com/v1/claude_code/routines";
const ID_VALID = /^trig_[A-Za-z0-9]+$/;
const SESI_AWAL = "https://claude.ai/code/";
const BATAS_WAKTU_MS = 20_000;

export function pemicuSiap(env: {
  ANALISIS_TRIGGER_ID?: string;
  ANALISIS_TRIGGER_TOKEN?: string;
}): boolean {
  return Boolean(env.ANALISIS_TRIGGER_ID) && Boolean(env.ANALISIS_TRIGGER_TOKEN);
}

export function pemicuKerjaSiap(env: {
  KERJA_TRIGGER_ID?: string;
  KERJA_TRIGGER_TOKEN?: string;
}): boolean {
  return Boolean(env.KERJA_TRIGGER_ID) && Boolean(env.KERJA_TRIGGER_TOKEN);
}

function galatLimit(retryAfter: string | null): string {
  const awal = "Batas pemicu per jam tercapai. Coba lagi";
  const detik = retryAfter !== null && /^\d+$/.test(retryAfter.trim()) ? Number(retryAfter) : NaN;
  if (!Number.isFinite(detik) || detik <= 0) return `${awal} nanti`;
  return `${awal} sekitar ${Math.ceil(detik / 60)} menit lagi`;
}

export type NamaVariabel = { id: string; token: string };

function galatStatus(status: number, retryAfter: string | null, nama: NamaVariabel): string {
  if (status === 400) return "Pemicu menolak permintaan. Tugas terjadwalnya mungkin sedang dijeda";
  if (status === 401) {
    return `Kunci pemicu ditolak. Buat kunci baru di claude.ai lalu perbarui ${nama.token} di Coolify`;
  }
  if (status === 403) return "Akun tidak punya akses ke pemicu ini";
  if (status === 404) return `Tugas terjadwal tidak ditemukan. Periksa ${nama.id}`;
  if (status === 429) return galatLimit(retryAfter);
  return "Layanan Claude sedang bermasalah. Coba lagi nanti";
}

/** Menembak pemicu API tugas terjadwal. Token tidak pernah masuk ke hasil, galat, atau log. */
export async function picuRutin(
  teks: string,
  d: { id: string; token: string; nama: NamaVariabel; fetchImpl?: typeof fetch },
): Promise<HasilPemicu> {
  if (!ID_VALID.test(d.id)) return { ok: false, error: `${d.nama.id} tidak valid` };
  const fetchFn = d.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchFn(`${API}/${d.id}/fire`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${d.token}`,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "experimental-cc-routine-2026-04-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({ text: teks }),
      signal: AbortSignal.timeout(BATAS_WAKTU_MS),
    });
  } catch {
    // Teks galat asli sengaja dibuang: bisa memuat isi header.
    return { ok: false, error: "Tidak bisa menghubungi Claude. Coba lagi nanti" };
  }

  if (!res.ok) return { ok: false, error: galatStatus(res.status, res.headers.get("retry-after"), d.nama) };

  const badan: unknown = await res.json().catch(() => null);
  const url =
    typeof badan === "object" && badan !== null
      ? (badan as { claude_code_session_url?: unknown }).claude_code_session_url
      : undefined;
  return { ok: true, sesiUrl: typeof url === "string" && url.startsWith(SESI_AWAL) ? url : null };
}

export function picuAnalisis(
  p: PermintaanAnalisis,
  d: { id: string; token: string; fetchImpl?: typeof fetch },
): Promise<HasilPemicu> {
  return picuRutin(JSON.stringify(p), {
    ...d,
    nama: { id: "ANALISIS_TRIGGER_ID", token: "ANALISIS_TRIGGER_TOKEN" },
  });
}
