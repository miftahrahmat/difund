import { MetaApiError, postForm } from "./graph";

/**
 * Form POST act_<akun>/campaigns untuk kampanye baru: Sales, anggaran harian di tingkat kampanye,
 * biaya terendah, tanpa kategori iklan khusus, dan PAUSED. `anggaranHarianMeta` dalam satuan Graph (lihat keSatuanMeta).
 */
export function susunFormKampanye(a: { nama: string; anggaranHarianMeta: number }): Record<string, string> {
  return {
    name: a.nama,
    objective: "OUTCOME_SALES",
    status: "PAUSED",
    buying_type: "AUCTION",
    special_ad_categories: "[]",
    daily_budget: String(Math.round(a.anggaranHarianMeta)),
    bid_strategy: "LOWEST_COST_WITHOUT_CAP",
  };
}

export async function buatKampanyePaused(
  adAccountId: string,
  form: Record<string, string>,
  f?: typeof fetch,
): Promise<string> {
  const res = (await postForm(`act_${adAccountId}/campaigns`, form, f ?? fetch)) as { id?: string };
  if (!res?.id) throw new MetaApiError("Meta API: id kampanye tidak ada di respons");
  return res.id;
}
