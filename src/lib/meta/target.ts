/**
 * Target ad set: umur, gender, dan penempatan. Dipakai untuk ad set baru dan untuk mengubah ad set yang sudah ada.
 * Nama posisi dibuat jelas untuk agen dan dipetakan ke field targeting Meta.
 */

import { getJson, graphUrl, postForm } from "./graph";
import { POSISI, type GenderAdset, type Penempatan } from "./posisi";

export { GENDER_ADSET, NAMA_POSISI, POSISI, type GenderAdset, type Penempatan } from "./posisi";

type Mentah = Record<string, unknown>;

const KUNCI_PENEMPATAN = [
  "publisher_platforms",
  "facebook_positions",
  "instagram_positions",
  "messenger_positions",
  "audience_network_positions",
];
const GENDER_META: Record<GenderAdset, number[] | null> = { semua: null, pria: [1], wanita: [2] };

/** Field penempatan targeting untuk `p`; `{}` berarti otomatis. */
export function fieldPenempatan(p: Penempatan): Mentah {
  if (p === "otomatis") return {};
  if (p === "instagram" || p === "facebook") return { publisher_platforms: [p] };
  const out: Mentah = {};
  const platform: string[] = [];
  for (const nama of p) {
    const pos = POSISI[nama];
    if (!pos) continue;
    if (!platform.includes(pos.platform)) platform.push(pos.platform);
    const k = `${pos.platform}_positions`;
    out[k] = [...((out[k] as string[] | undefined) ?? []), pos.meta];
  }
  return { publisher_platforms: platform, ...out };
}

export type UbahTarget = { umurMin?: number; umurMaks?: number; gender?: GenderAdset; penempatan?: Penempatan };

/**
 * Targeting baru dari targeting lama: yang lain (lokasi, minat, audiens) tetap. Bila umur atau gender diubah,
 * Advantage+ audience dimatikan agar dipakai persis (dengan Advantage+ audience Meta memperlakukannya sebagai saran).
 */
export function terapkanTarget(lama: Mentah, u: UbahTarget): Mentah {
  const t: Mentah = { ...lama };
  if (u.umurMin !== undefined) t.age_min = u.umurMin;
  if (u.umurMaks !== undefined) t.age_max = u.umurMaks;
  if (u.gender !== undefined) {
    const g = GENDER_META[u.gender];
    if (g) t.genders = g;
    else delete t.genders;
  }
  if (u.umurMin !== undefined || u.umurMaks !== undefined || u.gender !== undefined) {
    t.targeting_automation = { ...((lama.targeting_automation as Mentah | undefined) ?? {}), advantage_audience: 0 };
  }
  if (u.penempatan !== undefined) {
    for (const k of KUNCI_PENEMPATAN) delete t[k];
    Object.assign(t, fieldPenempatan(u.penempatan));
  }
  return t;
}

export type RingkasTarget = { umur: string; gender: string; penempatan: string };

const LABEL_META: Record<string, Record<string, string>> = {
  facebook: Object.fromEntries(Object.values(POSISI).filter((p) => p.platform === "facebook").map((p) => [p.meta, p.label])),
  instagram: Object.fromEntries(Object.values(POSISI).filter((p) => p.platform === "instagram").map((p) => [p.meta, p.label])),
};
const LABEL_PLATFORM: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  audience_network: "Audience Network",
  messenger: "Messenger",
};

/** Ringkasan target yang terbaca manusia, untuk kartu dan catatan riwayat. */
export function ringkasTarget(t: Mentah): RingkasTarget {
  const min = Number(t.age_min ?? 18);
  const maks = Number(t.age_max ?? 65);
  const g = Array.isArray(t.genders) ? (t.genders as number[]) : [];
  const gender = g.length === 1 ? (g[0] === 1 ? "Pria" : "Wanita") : "Semua";
  const platform = Array.isArray(t.publisher_platforms) ? (t.publisher_platforms as string[]) : [];
  let penempatan = "Otomatis (Advantage+)";
  if (platform.length > 0) {
    penempatan = platform
      .map((p) => {
        const pos = t[`${p}_positions`];
        // Audience Network dan Messenger cukup disebut platformnya.
        if (!LABEL_META[p]) return LABEL_PLATFORM[p] ?? p;
        if (!Array.isArray(pos) || pos.length === 0) return `${LABEL_PLATFORM[p] ?? p} (semua posisi)`;
        return (pos as string[]).map((x) => LABEL_META[p]?.[x] ?? `${LABEL_PLATFORM[p] ?? p} ${x}`).join(", ");
      })
      .join(", ");
  }
  return { umur: `${min}–${maks}${maks >= 65 ? "+" : ""}`, gender, penempatan };
}

export type AdsetTarget = { id: string; nama: string; status: string; campaignId: string; targeting: Mentah };

export async function bacaTargetAdset(id: string, f?: typeof fetch): Promise<AdsetTarget> {
  const r = (await getJson(graphUrl(id, { fields: "name,effective_status,campaign_id,targeting" }), f ?? fetch)) as Mentah;
  return {
    id,
    nama: String(r.name ?? ""),
    status: String(r.effective_status ?? ""),
    campaignId: String(r.campaign_id ?? ""),
    targeting: (r.targeting ?? {}) as Mentah,
  };
}

export async function ubahTargeting(id: string, targeting: Mentah, f?: typeof fetch): Promise<void> {
  await postForm(id, { targeting: JSON.stringify(targeting) }, f ?? fetch);
}
