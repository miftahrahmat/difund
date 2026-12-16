import { z } from "zod";

const schema = z.object({
  OWNER_EMAIL: z.string().min(1),
  AUTH_SECRET: z.string().min(1),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  TOKEN_ENC_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, "harus 64 karakter hex (32 byte)"),
  TOKEN_STORE_PATH: z.string().min(1).default("/data/google-token.enc"),
  CONFIG_SPREADSHEET_ID: z.string().min(1),
  META_ACCESS_TOKEN: z.string().min(1),
  META_API_VERSION: z.string().min(1).default("v23.0"),
  METABASE_URL: z.string().min(1),
  METABASE_API_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(1),
  // Basis tautan berkas bertanda; garis miring di akhir dibuang.
  DIFUND_URL: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z
      .string()
      .min(1)
      .transform((u) => u.replace(/\/+$/, ""))
      .default("https://indit.amalsholeh.com"),
  ),
  // Kosong dianggap tidak diisi: pencarian foto stok mati (503).
  PIXABAY_API_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  // Kosong dianggap tidak diisi: API agen mati (503).
  AGENT_TOKEN: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(32).optional(),
  ),
  // Pemicu API tugas terjadwal "Analisis sesuai permintaan". Kosong dianggap
  // tidak diisi: tombol Analisis sekarang dinonaktifkan. Isi sengaja tidak
  // divalidasi di sini; pemicu.ts memeriksa id sebelum dipakai.
  ANALISIS_TRIGGER_ID: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  ANALISIS_TRIGGER_TOKEN: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  // Pemicu API tugas terjadwal "Kerjakan sekarang". Aturannya sama dengan
  // ANALISIS_TRIGGER_*: kosong dianggap tidak diisi, isi diperiksa di pemicu.ts.
  KERJA_TRIGGER_ID: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  KERJA_TRIGGER_TOKEN: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Konfigurasi environment tidak valid: ${detail}`);
  }
  return result.data;
}

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Hanya untuk tes: paksa getEnv() membaca ulang process.env. */
export function resetEnvCacheForTests(): void {
  cached = undefined;
}
