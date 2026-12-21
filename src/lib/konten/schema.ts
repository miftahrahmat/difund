import { z } from "zod";
import { memuatDataPribadi } from "../laporan/schema";
import { UKURAN_KONTEN } from "./types";

/** 8 MB data mentah dalam base64, dibulatkan ke atas. */
const MAKS_BASE64 = Math.ceil((8 * 1024 * 1024) / 3) * 4;

export const PESAN_PRIBADI = "Isi tidak boleh memuat email atau nomor telepon";

export const wajib = (max: number, nama: string) =>
  z
    .string({ error: `${nama} wajib diisi` })
    .trim()
    .min(1, `${nama} wajib diisi`)
    .max(max, `${nama} maksimal ${max} karakter`);

const tautanDesain = z
  .string({ error: "Tautan desain harus berupa teks" })
  .trim()
  .refine((s) => s === "" || s.startsWith("https://www.canva.com/"), {
    message: "Tautan desain harus berupa https://www.canva.com/…",
  })
  .max(2000, "Tautan desain maksimal 2000 karakter")
  .default("");

/** Teks iklan dan daftar foto, dipakai bersama konten gambar dan video. */
export const skemaTeks = z.object(
  {
    utama: wajib(2000, "Teks utama"),
    judul: wajib(255, "Judul"),
    deskripsi: z
      .string({ error: "Deskripsi harus berupa teks" })
      .trim()
      .max(255, "Deskripsi maksimal 255 karakter")
      .default(""),
    cta: wajib(40, "CTA"),
  },
  { error: "Teks wajib diisi" },
);

const skemaItemAset = z
  .string({ error: "Foto harus berupa teks" })
  .trim()
  .max(200, "Nama foto maksimal 200 karakter");

export const skemaFotoDipakai = z
  .array(skemaItemAset, { error: "Foto dipakai harus berupa daftar" })
  .max(10, "Foto dipakai maksimal 10 item")
  .default([]);

/** Foto dan klip yang dipakai paket video: aturan per item sama, batas jumlah lebih longgar. */
export const skemaAsetVideo = z
  .array(skemaItemAset, { error: "Foto dipakai harus berupa daftar" })
  .max(20, "Foto dan klip dipakai maksimal 20 item")
  .default([]);

/** True bila teks iklan atau nama foto memuat email atau nomor telepon. */
export function teksMemuatDataPribadi(
  teks: z.infer<typeof skemaTeks>,
  fotoDipakai: string[],
): boolean {
  return [teks.utama, teks.judul, teks.deskripsi, teks.cta, ...fotoDipakai].some(memuatDataPribadi);
}

const schema = z.object({
  gambar: z
    .array(
      z
        .object({
          urlEkspor: wajib(4000, "Tautan ekspor").optional(),
          berkas: z
            .string({ error: "Berkas harus berupa base64" })
            .trim()
            .max(MAKS_BASE64, "Berkas lebih dari 8 MB")
            .regex(/^[A-Za-z0-9+/]+={0,2}$/, "Berkas harus berupa base64")
            .optional(),
          ukuran: z.enum(UKURAN_KONTEN, { error: "Ukuran harus 1080x1080, 1080x1350, atau 1080x1920" }),
          tautanDesain,
        })
        .refine((g) => (g.urlEkspor === undefined) !== (g.berkas === undefined), {
          message: "Isi tepat satu: berkas (base64 PNG/JPEG) atau urlEkspor",
        }),
      { error: "Gambar wajib diisi" },
    )
    .min(1, "Minimal 1 gambar")
    .max(4, "Maksimal 4 gambar"),
  teks: skemaTeks,
  fotoDipakai: skemaFotoDipakai,
});

export type KontenAgenInput = z.infer<typeof schema>;

export function parseKontenAgen(
  raw: unknown,
): { ok: true; data: KontenAgenInput } | { ok: false; error: string } {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const d = parsed.data;
  if (teksMemuatDataPribadi(d.teks, d.fotoDipakai)) return { ok: false, error: PESAN_PRIBADI };
  return { ok: true, data: d };
}
