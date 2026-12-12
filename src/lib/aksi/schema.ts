import { z } from "zod";
import { memuatDataPribadi } from "../laporan/schema";
import { CTA_META } from "../meta/creative";
import { GENDER_ADSET, PENEMPATAN_ADSET, type AksiMeta, type JenisAksi } from "./types";

const PESAN_PRIBADI = "Isi tidak boleh memuat email atau nomor telepon";

const wajib = (max: number, nama: string) =>
  z
    .string({ error: `${nama} wajib diisi` })
    .trim()
    .min(1, `${nama} wajib diisi`)
    .max(max, `${nama} maksimal ${max} karakter`);

/** ID boleh dikirim sebagai teks atau angka; angka di atas batas presisi JS ditolak agar ID tidak berubah. */
const idTeks = (nama: string, hanyaDigit: boolean) =>
  z
    .union([z.string(), z.number()], { error: `${nama} wajib diisi` })
    .refine((v) => typeof v === "string" || Number.isSafeInteger(v), {
      message: `${nama} terlalu panjang untuk angka; kirim sebagai teks`,
    })
    .transform((v) => String(v).trim())
    .pipe(
      z
        .string()
        .min(1, `${nama} wajib diisi`)
        .max(100, `${nama} maksimal 100 karakter`)
        .refine((s) => !hanyaDigit || /^\d+$/.test(s), { message: `${nama} harus berupa angka` }),
    );

function httpsSah(s: string): boolean {
  try {
    return new URL(s).protocol === "https:";
  } catch {
    return false;
  }
}

const alasan = wajib(1000, "Alasan");

const umur = (nama: string) =>
  z
    .number({ error: `${nama} harus bilangan bulat 18–65` })
    .int(`${nama} harus bilangan bulat 18–65`)
    .min(18, `${nama} harus bilangan bulat 18–65`)
    .max(65, `${nama} harus bilangan bulat 18–65`);

const adsetBaru = z
  .object(
    {
      kampanyeId: idTeks("ID kampanye", true),
      acuanAdsetId: idTeks("ID ad set acuan", true),
      nama: wajib(200, "Nama ad set"),
      umurMin: umur("Umur minimal"),
      umurMaks: umur("Umur maksimal"),
      gender: z.enum(GENDER_ADSET, { error: "Gender harus semua, pria, atau wanita" }).default("semua"),
      penempatan: z
        .enum(PENEMPATAN_ADSET, { error: "Penempatan harus otomatis, instagram, atau facebook" })
        .default("otomatis"),
      anggaranHarian: z
        .number({ error: "Anggaran harian ad set harus bilangan bulat > 0" })
        .int("Anggaran harian ad set harus bilangan bulat > 0")
        .positive("Anggaran harian ad set harus bilangan bulat > 0")
        .max(Number.MAX_SAFE_INTEGER, "Anggaran harian ad set terlalu besar")
        .nullable()
        .default(null),
      alasan,
    },
    { error: "adsetBaru harus berupa objek" },
  )
  .refine((a) => a.umurMin <= a.umurMaks, { message: "Umur minimal tidak boleh lebih dari umur maksimal" });

const iklanBaru = z.object(
  {
    kontenTugasId: idTeks("ID tugas konten", false),
    versi: z
      .number({ error: "Versi harus bilangan bulat ≥ 1" })
      .int("Versi harus bilangan bulat ≥ 1")
      .min(1, "Versi harus bilangan bulat ≥ 1"),
    adsetId: idTeks("ID ad set", true).optional(),
    adsetBaru: adsetBaru.optional(),
    namaIklan: wajib(200, "Nama iklan"),
    urlTujuan: z
      .string({ error: "URL tujuan harus berupa URL https://" })
      .trim()
      .max(2000, "URL tujuan maksimal 2000 karakter")
      .refine((s) => s === "" || httpsSah(s), { message: "URL tujuan harus berupa URL https://" })
      .default(""),
    cta: z.enum(CTA_META, { error: "CTA harus DONATE_NOW, LEARN_MORE, atau SIGN_UP" }).default("DONATE_NOW"),
  },
  { error: "Body harus berupa objek JSON" },
)
  .refine((r) => (r.adsetId === undefined) !== (r.adsetBaru === undefined), {
    message: "Isi salah satu: adsetId (ad set yang sudah ada) atau adsetBaru (ad set baru)",
  })
  .transform(({ adsetId, adsetBaru, ...r }) => ({ ...r, adsetId: adsetId ?? "", ...(adsetBaru ? { adsetBaru } : {}) }));

const jeda = z.object(
  {
    level: z.enum(["campaign", "adset", "ad"], { error: "Level harus campaign, adset, atau ad" }),
    targetId: idTeks("ID target", true),
    alasan,
  },
  { error: "Body harus berupa objek JSON" },
);

const anggaran = z.object(
  {
    level: z.enum(["campaign", "adset"], { error: "Level harus campaign atau adset" }),
    targetId: idTeks("ID target", true),
    anggaranHarianBaru: z
      .number({ error: "Anggaran harian baru harus bilangan bulat > 0" })
      .int("Anggaran harian baru harus bilangan bulat > 0")
      .positive("Anggaran harian baru harus bilangan bulat > 0")
      .max(Number.MAX_SAFE_INTEGER, "Anggaran harian baru terlalu besar"),
    alasan,
  },
  { error: "Body harus berupa objek JSON" },
);

/** Rincian aksi dari agen menurut jenis tugas; teks bebas dijaga dari data pribadi. */
export function parseAksiAgen(
  jenis: JenisAksi,
  raw: unknown,
): { ok: true; data: AksiMeta["rincian"] } | { ok: false; error: string } {
  const parsed =
    jenis === "iklan baru" ? iklanBaru.safeParse(raw) : jenis === "jeda iklan" ? jeda.safeParse(raw) : anggaran.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const d = parsed.data;
  const teks = "namaIklan" in d ? [d.namaIklan, ...(d.adsetBaru ? [d.adsetBaru.nama, d.adsetBaru.alasan] : [])] : [d.alasan];
  if (teks.some(memuatDataPribadi)) return { ok: false, error: PESAN_PRIBADI };
  return { ok: true, data: d };
}
