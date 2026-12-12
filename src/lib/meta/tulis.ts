import { MetaApiError, getJson, graphUrl, postForm } from "./graph";

const F = (f?: typeof fetch): typeof fetch => f ?? fetch;

/** Unggah gambar ke akun iklan; mengembalikan hash. */
export async function unggahGambar(
  adAccountId: string,
  data: Buffer,
  f?: typeof fetch,
): Promise<string> {
  const res = (await postForm(
    `act_${adAccountId}/adimages`,
    { bytes: data.toString("base64") },
    F(f),
  )) as { images?: Record<string, { hash?: string }> };
  const hash = Object.values(res?.images ?? {})[0]?.hash;
  if (!hash) throw new MetaApiError("Meta API: hash gambar tidak ada di respons");
  return hash;
}

async function buatObjek(
  path: string,
  form: Record<string, string>,
  f?: typeof fetch,
): Promise<string> {
  const res = (await postForm(path, form, F(f))) as { id?: string };
  if (!res?.id) throw new MetaApiError("Meta API: id objek tidak ada di respons");
  return res.id;
}

export function buatCreative(
  adAccountId: string,
  spec: Record<string, string>,
  f?: typeof fetch,
): Promise<string> {
  return buatObjek(`act_${adAccountId}/adcreatives`, spec, f);
}

export function buatIklanPaused(
  adAccountId: string,
  a: { nama: string; adsetId: string; creativeId: string },
  f?: typeof fetch,
): Promise<string> {
  return buatObjek(
    `act_${adAccountId}/ads`,
    {
      name: a.nama,
      adset_id: a.adsetId,
      creative: JSON.stringify({ creative_id: a.creativeId }),
      status: "PAUSED",
    },
    f,
  );
}

export async function ubahStatus(
  id: string,
  status: "ACTIVE" | "PAUSED" | "ARCHIVED",
  f?: typeof fetch,
): Promise<void> {
  await postForm(id, { status }, F(f));
}

export async function ubahAnggaranHarian(
  id: string,
  nilaiMeta: number,
  f?: typeof fetch,
): Promise<void> {
  await postForm(id, { daily_budget: String(Math.round(nilaiMeta)) }, F(f));
}

/** URL iframe pratinjau (https://www.facebook.com/…) untuk sebuah creative. */
export async function pratinjau(
  creativeId: string,
  format: "MOBILE_FEED_STANDARD" | "INSTAGRAM_STORY",
  f?: typeof fetch,
): Promise<string> {
  const res = (await getJson(
    graphUrl(`${creativeId}/previews`, { ad_format: format }),
    F(f),
  )) as { data?: { body?: string }[] };
  const html = res?.data?.[0]?.body;
  if (!html) throw new MetaApiError("Meta API: pratinjau tidak tersedia");
  const m = /<iframe[^>]*\ssrc="([^"]+)"/.exec(html);
  if (!m) throw new MetaApiError("Meta API: pratinjau tidak memuat iframe");
  const src = m[1].replace(/&amp;/g, "&");
  let u: URL | null = null;
  try {
    u = new URL(src);
  } catch {
    /* tetap null */
  }
  // Meta memakai beberapa subdomain facebook.com untuk pratinjau (www, business, …); host lain ditolak.
  const host = u?.hostname ?? "";
  const dipercaya = u?.protocol === "https:" && !u.port && (host === "facebook.com" || host.endsWith(".facebook.com"));
  if (!dipercaya) throw new MetaApiError(`Meta API: alamat pratinjau tidak dipercaya (${host || "tidak terbaca"})`);
  return src;
}
