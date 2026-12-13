import type { AdsetBaru } from "../aksi/types";
import { MetaApiError, getJson, graphUrl, postForm } from "./graph";
import { terapkanTarget } from "./target";

type Mentah = Record<string, unknown>;

/** Ad set acuan beserta kampanyenya: sumber pengaturan pengiriman untuk ad set baru. */
export type AcuanAdset = {
  id: string;
  nama: string;
  campaignId: string;
  kampanye: { nama: string; objective: string; anggaranKampanye: boolean };
  dinamis: boolean;
  mentah: Mentah;
};

const FIELDS_ACUAN = [
  "name",
  "campaign_id",
  "campaign{id,name,objective,daily_budget,lifetime_budget}",
  "is_dynamic_creative",
  "optimization_goal",
  "billing_event",
  "bid_strategy",
  "bid_amount",
  "promoted_object",
  "destination_type",
  "attribution_spec",
  "targeting",
].join(",");

const adaAnggaran = (v: unknown): boolean => v !== undefined && v !== null && Number(v) > 0;

export async function bacaAcuanAdset(id: string, f?: typeof fetch): Promise<AcuanAdset> {
  const r = (await getJson(graphUrl(id, { fields: FIELDS_ACUAN }), f ?? fetch)) as Mentah & { campaign?: Mentah };
  const k = r.campaign ?? {};
  return {
    id,
    nama: String(r.name ?? ""),
    campaignId: String(r.campaign_id ?? k.id ?? ""),
    kampanye: {
      nama: String(k.name ?? ""),
      objective: String(k.objective ?? ""),
      anggaranKampanye: adaAnggaran(k.daily_budget) || adaAnggaran(k.lifetime_budget),
    },
    dinamis: r.is_dynamic_creative === true,
    mentah: r,
  };
}

/** Kunci targeting acuan yang disalin: lokasi dan bahasa. Minat dan audiens khusus sengaja tidak (target luas). */
const SALIN_TARGETING = ["geo_locations", "excluded_geo_locations", "locales"];

/** Bagian rencana yang menentukan targeting: umur, gender, dan penempatan. */
export type TargetRencana = Pick<AdsetBaru, "umurMin" | "umurMaks" | "gender" | "penempatan">;

/** Targeting ad set baru: lokasi acuan + umur, gender, dan penempatan dari rencana; Advantage+ audience mati. */
export function susunTargeting(acuan: Mentah, a: TargetRencana): Mentah {
  const t = (acuan.targeting ?? {}) as Mentah;
  const out: Mentah = {};
  for (const k of SALIN_TARGETING) if (t[k] !== undefined) out[k] = t[k];
  if (!out.geo_locations) throw new MetaApiError("Meta API: ad set acuan tidak punya lokasi target");
  // Tanpa publisher_platforms Meta memakai penempatan otomatis (Advantage+ placements). Umur dan gender rencana
  // dipakai apa adanya (Advantage+ audience mati), bukan sekadar saran.
  return terapkanTarget(out, { umurMin: a.umurMin, umurMaks: a.umurMaks, gender: a.gender, penempatan: a.penempatan });
}

const SALIN_LANGSUNG = ["optimization_goal", "billing_event", "destination_type"];
const SALIN_JSON = ["promoted_object", "attribution_spec"];

/**
 * Form POST act_<akun>/adsets. `nilaiAnggaranMeta` dalam satuan Graph (lihat keSatuanMeta), null bila
 * kampanye memakai anggaran kampanye. Strategi tawaran hanya disalin bila anggaran ada di ad set.
 */
export function susunFormAdset(
  acuan: AcuanAdset,
  a: AdsetBaru,
  nilaiAnggaranMeta: number | null,
): Record<string, string> {
  const m = acuan.mentah;
  const form: Record<string, string> = {
    name: a.nama,
    campaign_id: acuan.campaignId,
    status: "PAUSED",
    targeting: JSON.stringify(susunTargeting(m, a)),
  };
  for (const k of SALIN_LANGSUNG) if (m[k] !== undefined && m[k] !== null && m[k] !== "") form[k] = String(m[k]);
  for (const k of SALIN_JSON) if (m[k] !== undefined && m[k] !== null) form[k] = JSON.stringify(m[k]);
  if (nilaiAnggaranMeta !== null) {
    form.daily_budget = String(Math.round(nilaiAnggaranMeta));
    if (m.bid_strategy) form.bid_strategy = String(m.bid_strategy);
    if (adaAnggaran(m.bid_amount)) form.bid_amount = String(m.bid_amount);
  }
  return form;
}

/**
 * Form POST act_<akun>/adsets untuk ad set di kampanye yang baru dibuat. Anggaran dan tawaran ada di kampanye,
 * jadi tidak disalin dari acuan.
 */
export function susunFormAdsetDi(
  acuan: AcuanAdset,
  a: TargetRencana & { nama: string },
  campaignId: string,
): Record<string, string> {
  const m = acuan.mentah;
  const form: Record<string, string> = {
    name: a.nama,
    campaign_id: campaignId,
    status: "PAUSED",
    targeting: JSON.stringify(susunTargeting(m, a)),
  };
  for (const k of SALIN_LANGSUNG) if (m[k] !== undefined && m[k] !== null && m[k] !== "") form[k] = String(m[k]);
  for (const k of SALIN_JSON) if (m[k] !== undefined && m[k] !== null) form[k] = JSON.stringify(m[k]);
  return form;
}

export async function buatAdsetPaused(
  adAccountId: string,
  form: Record<string, string>,
  f?: typeof fetch,
): Promise<string> {
  const res = (await postForm(`act_${adAccountId}/adsets`, form, f ?? fetch)) as { id?: string };
  if (!res?.id) throw new MetaApiError("Meta API: id ad set tidak ada di respons");
  return res.id;
}
