import { z } from "zod";
import { memuatDataPribadi } from "../laporan/schema";
import { CTA_META } from "../meta/creative";
import { GENDER_ADSET, NAMA_POSISI } from "../meta/target";
import type { AksiMeta, JenisAksi, RincianKampanyeBaru } from "./types";

export const PESAN_PRIBADI = "Isi tidak boleh memuat email atau nomor telepon";

const wajib = (max: number, nama: string) =>
  z
    .string({ error: `${nama} wajib diisi` })
    .trim()
    .min(1, `${nama} wajib diisi`)
    .max(max, `${nama} maksimal ${max} karakter`);

/** ID boleh dikirim sebagai teks atau angka; angka di atas batas presisi JS ditolak agar ID tidak berubah. */
export const idTeks = (nama: string, hanyaDigit: boolean) =>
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

export const alasan = wajib(1000, "Alasan");

const umur = (nama: string) =>
  z
    .number({ error: `${nama} harus bilangan bulat 18–65` })
    .int(`${nama} harus bilangan bulat 18–65`)
    .min(18, `${nama} harus bilangan bulat 18–65`)
    .max(65, `${nama} harus bilangan bulat 18–65`);

const PESAN_PENEMPATAN = `Penempatan harus otomatis, instagram, facebook, atau daftar posisi (${NAMA_POSISI.join(", ")})`;
const penempatan = z.union(
  [
    z.enum(["otomatis", "instagram", "facebook"]),
    z
      .array(z.enum(NAMA_POSISI), { error: PESAN_PENEMPATAN })
      .min(1, PESAN_PENEMPATAN)
      .transform((a) => [...new Set(a)]),
  ],
  { error: PESAN_PENEMPATAN },
);
const gender = z.enum(GENDER_ADSET, { error: "Gender harus semua, pria, atau wanita" });

const adsetBaru = z
  .object(
    {
      kampanyeId: idTeks("ID kampanye", true),
      acuanAdsetId: idTeks("ID ad set acuan", true),
      nama: wajib(200, "Nama ad set"),
      umurMin: umur("Umur minimal"),
      umurMaks: umur("Umur maksimal"),
      gender: gender.default("semua"),
      penempatan: penempatan.default("otomatis"),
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

const MIN_HARIAN_PER_ADSET = 50000;

const kampanyeBaru = z
  .object(
    {
      kampanye: z.object(
        {
          nama: wajib(200, "Nama kampanye"),
          anggaranHarian: z
            .number({ error: "Anggaran harian kampanye harus bilangan bulat > 0" })
            .int("Anggaran harian kampanye harus bilangan bulat > 0")
            .positive("Anggaran harian kampanye harus bilangan bulat > 0")
            .max(Number.MAX_SAFE_INTEGER, "Anggaran harian kampanye terlalu besar"),
          acuanAdsetId: idTeks("ID ad set acuan", true),
          alasan,
        },
        { error: "kampanye harus berupa objek" },
      ),
      adset: z
        .array(
          z
            .object(
              {
                nama: wajib(200, "Nama ad set"),
                umurMin: umur("Umur minimal"),
                umurMaks: umur("Umur maksimal"),
                gender: gender.default("semua"),
                penempatan: penempatan.default("otomatis"),
              },
              { error: "Ad set harus berupa objek" },
            )
            .refine((a) => a.umurMin <= a.umurMaks, { message: "Umur minimal tidak boleh lebih dari umur maksimal" }),
          { error: "adset harus berupa daftar" },
        )
        .min(1, "Minimal 1 ad set")
        .max(3, "Maksimal 3 ad set"),
      iklan: z
        .array(
          z.object(
            {
              kontenTugasId: idTeks("ID tugas konten", false),
              versi: z
                .number({ error: "Versi harus bilangan bulat ≥ 1" })
                .int("Versi harus bilangan bulat ≥ 1")
                .min(1, "Versi harus bilangan bulat ≥ 1"),
              namaIklan: wajib(200, "Nama iklan"),
              cta: z.enum(CTA_META, { error: "CTA harus DONATE_NOW, LEARN_MORE, atau SIGN_UP" }).default("LEARN_MORE"),
            },
            { error: "Iklan harus berupa objek" },
          ),
          { error: "iklan harus berupa daftar" },
        )
        .min(2, "Minimal 2 iklan")
        .max(6, "Maksimal 6 iklan")
        .refine((l) => new Set(l.map((i) => i.kontenTugasId)).size === l.length, { message: "Konten iklan tidak boleh ganda" }),
      urlTujuan: z
        .string({ error: "URL tujuan harus berupa URL https://" })
        .trim()
        .max(2000, "URL tujuan maksimal 2000 karakter")
        .refine((s) => s === "" || httpsSah(s), { message: "URL tujuan harus berupa URL https://" })
        .default(""),
    },
    { error: "Body harus berupa objek JSON" },
  )
  .refine((r) => r.kampanye.anggaranHarian >= MIN_HARIAN_PER_ADSET * r.adset.length, {
    message: "Anggaran harian kampanye minimal Rp 50.000 per ad set",
  });

const jeda = z.object(
  {
    level: z.enum(["campaign", "adset", "ad"], { error: "Level harus campaign, adset, atau ad" }),
    targetId: idTeks("ID target", true),
    alasan,
    nyalakan: z.boolean({ error: "nyalakan harus true atau false" }).default(false),
  },
  { error: "Body harus berupa objek JSON" },
);

/** Isian ubah anggaran; dipakai juga oleh perubahan langsung agen. */
export const isianAnggaran = {
  level: z.enum(["campaign", "adset"], { error: "Level harus campaign atau adset" }),
  targetId: idTeks("ID target", true),
  anggaranHarianBaru: z
    .number({ error: "Anggaran harian baru harus bilangan bulat > 0" })
    .int("Anggaran harian baru harus bilangan bulat > 0")
    .positive("Anggaran harian baru harus bilangan bulat > 0")
    .max(Number.MAX_SAFE_INTEGER, "Anggaran harian baru terlalu besar"),
  alasan,
};

const anggaran = z.object(
  isianAnggaran,
  { error: "Body harus berupa objek JSON" },
);

const target = z.object(
  {
    adsetId: idTeks("ID ad set", true),
    target: z
      .object(
        {
          umurMin: umur("Umur minimal").optional(),
          umurMaks: umur("Umur maksimal").optional(),
          gender: gender.optional(),
          penempatan: penempatan.optional(),
        },
        { error: "target harus berupa objek" },
      )
      .refine((t) => Object.values(t).some((v) => v !== undefined), {
        message: "Isi minimal satu dari umurMin, umurMaks, gender, atau penempatan",
      })
      .refine((t) => t.umurMin === undefined || t.umurMaks === undefined || t.umurMin <= t.umurMaks, {
        message: "Umur minimal tidak boleh lebih dari umur maksimal",
      })
      .transform((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)) as typeof t),
    alasan,
  },
  { error: "Body harus berupa objek JSON" },
);

/** Rincian aksi dari agen menurut jenis tugas; teks bebas dijaga dari data pribadi. */
export function parseAksiAgen(
  jenis: JenisAksi,
  raw: unknown,
): { ok: true; data: AksiMeta["rincian"] } | { ok: false; error: string } {
  const skema = { "iklan baru": iklanBaru, "kampanye baru": kampanyeBaru, "jeda iklan": jeda, "ubah anggaran": anggaran, "ubah target": target }[jenis];
  const parsed = skema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const d = parsed.data;
  const teks =
    "kampanye" in d
      ? teksKampanyeBaru(d)
      : "namaIklan" in d
        ? [d.namaIklan, ...(d.adsetBaru ? [d.adsetBaru.nama, d.adsetBaru.alasan] : [])]
        : [d.alasan];
  if (teks.some(memuatDataPribadi)) return { ok: false, error: PESAN_PRIBADI };
  return { ok: true, data: d };
}

function teksKampanyeBaru(d: RincianKampanyeBaru): string[] {
  return [d.kampanye.nama, d.kampanye.alasan, ...d.adset.map((a) => a.nama), ...d.iklan.map((i) => i.namaIklan)];
}
