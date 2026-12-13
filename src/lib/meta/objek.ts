import { dariSatuanMeta } from "./uang";
import { MetaApiError, actUrl, getAll, getJson, graphUrl } from "./graph";

export type Level = "campaign" | "adset" | "ad";
export type AdsetMeta = {
  id: string;
  nama: string;
  status: string;
  anggaranHarian: number | null;
  anggaranTotal: number | null;
  dinamis: boolean;
};
export type KampanyeMeta = {
  id: string;
  nama: string;
  status: string;
  objective: string;
  anggaranHarian: number | null;
  anggaranTotal: number | null;
  adset: AdsetMeta[];
};
export type TempatAnggaran = {
  level: "campaign" | "adset";
  id: string;
  nama: string;
  harianSekarang: number;
};

export class AnggaranTidakDidukung extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnggaranTidakDidukung";
  }
}

const F = (f?: typeof fetch): typeof fetch => f ?? fetch;

function anggaran(v: unknown, mataUang: string): number | null {
  const n = Number(v);
  if (v === undefined || v === null || !Number.isFinite(n) || n === 0) return null;
  return dariSatuanMeta(n, mataUang);
}

export async function bacaMataUang(
  adAccountId: string,
  f?: typeof fetch,
): Promise<string> {
  const res = (await getJson(
    actUrl(adAccountId, "", { fields: "currency" }),
    F(f),
  )) as { currency?: string };
  if (!res?.currency)
    throw new MetaApiError("Meta API: mata uang akun iklan tidak terbaca");
  return res.currency;
}

type Mentah = Record<string, unknown>;

export async function bacaKampanyeProgram(
  adAccountId: string,
  campaignIds: string[],
  f?: typeof fetch,
): Promise<KampanyeMeta[]> {
  if (campaignIds.length === 0) return [];
  const mu = await bacaMataUang(adAccountId, f);
  const res = (await getJson(
    graphUrl("", {
      ids: campaignIds.join(","),
      fields: "id,name,effective_status,objective,daily_budget,lifetime_budget",
    }),
    F(f),
  )) as Record<string, Mentah>;
  const out: KampanyeMeta[] = [];
  for (const id of campaignIds) {
    const k = res?.[id];
    if (!k) continue;
    const sets = await getAll<Mentah>(
      graphUrl(`${id}/adsets`, {
        fields:
          "id,name,effective_status,daily_budget,lifetime_budget,is_dynamic_creative",
      }),
      F(f),
    );
    out.push({
      id: String(k.id ?? id),
      nama: String(k.name ?? ""),
      status: String(k.effective_status ?? ""),
      objective: String(k.objective ?? ""),
      anggaranHarian: anggaran(k.daily_budget, mu),
      anggaranTotal: anggaran(k.lifetime_budget, mu),
      adset: sets.map((s) => ({
        id: String(s.id ?? ""),
        nama: String(s.name ?? ""),
        status: String(s.effective_status ?? ""),
        anggaranHarian: anggaran(s.daily_budget, mu),
        anggaranTotal: anggaran(s.lifetime_budget, mu),
        dinamis: s.is_dynamic_creative === true,
      })),
    });
  }
  return out;
}

/**
 * Jumlah anggaran harian semua objek ACTIVE: anggaran kampanye dihitung sekali, anggaran ad set hanya bila
 * kampanyenya tidak punya anggaran. Anggaran total (lifetime) diabaikan. `kecuali`: ID kampanye yang tidak
 * dihitung, yaitu kampanye baru milik aksi yang sedang dinilai (Tayangkan ulang, kartu setelah tayang), supaya
 * anggarannya tidak terhitung dua kali bersama "+ anggaran baru".
 */
export function jumlahAnggaranAktif(kampanye: KampanyeMeta[], kecuali?: string): number {
  let total = 0;
  for (const k of kampanye) {
    if (k.status !== "ACTIVE" || (kecuali && k.id === kecuali)) continue;
    if (k.anggaranHarian !== null) {
      total += k.anggaranHarian;
      continue;
    }
    for (const s of k.adset) if (s.status === "ACTIVE") total += s.anggaranHarian ?? 0;
  }
  return total;
}

export async function kampanyeDari(
  level: Level,
  id: string,
  f?: typeof fetch,
): Promise<{ campaignId: string; nama: string; status: string }> {
  if (level === "campaign") {
    const r = (await getJson(
      graphUrl(id, { fields: "id,name,effective_status" }),
      F(f),
    )) as Mentah;
    return {
      campaignId: String(r.id ?? id),
      nama: String(r.name ?? ""),
      status: String(r.effective_status ?? ""),
    };
  }
  const r = (await getJson(
    graphUrl(id, { fields: "campaign_id,name,effective_status" }),
    F(f),
  )) as Mentah;
  return {
    campaignId: String(r.campaign_id ?? ""),
    nama: String(r.name ?? ""),
    status: String(r.effective_status ?? ""),
  };
}

const MSG_LIFETIME =
  "Anggaran total (lifetime) tidak bisa diubah dari Difund. Ubah di Ads Manager.";
const MSG_PER_ADSET =
  "Kampanye ini memakai anggaran per ad set. Sebutkan ad set-nya.";

export async function tempatAnggaran(
  level: "campaign" | "adset",
  id: string,
  mataUang: string,
  f?: typeof fetch,
): Promise<TempatAnggaran> {
  if (level === "campaign") {
    const k = (await getJson(
      graphUrl(id, { fields: "name,daily_budget,lifetime_budget" }),
      F(f),
    )) as Mentah;
    if (anggaran(k.lifetime_budget, mataUang) !== null)
      throw new AnggaranTidakDidukung(MSG_LIFETIME);
    const h = anggaran(k.daily_budget, mataUang);
    if (h === null) throw new AnggaranTidakDidukung(MSG_PER_ADSET);
    return { level: "campaign", id, nama: String(k.name ?? ""), harianSekarang: h };
  }
  const s = (await getJson(
    graphUrl(id, {
      fields:
        "name,daily_budget,lifetime_budget,campaign{id,name,daily_budget,lifetime_budget}",
    }),
    F(f),
  )) as Mentah & { campaign?: Mentah };
  const k = s.campaign ?? {};
  if (
    anggaran(s.lifetime_budget, mataUang) !== null ||
    anggaran(k.lifetime_budget, mataUang) !== null
  )
    throw new AnggaranTidakDidukung(MSG_LIFETIME);
  const hAdset = anggaran(s.daily_budget, mataUang);
  if (hAdset !== null)
    return { level: "adset", id, nama: String(s.name ?? ""), harianSekarang: hAdset };
  const hKamp = anggaran(k.daily_budget, mataUang);
  if (hKamp !== null)
    return {
      level: "campaign",
      id: String(k.id ?? ""),
      nama: String(k.name ?? ""),
      harianSekarang: hKamp,
    };
  throw new AnggaranTidakDidukung(
    "Ad set ini tidak punya anggaran harian yang bisa diubah.",
  );
}
