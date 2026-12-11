import { z } from "zod";
import { addDays } from "../dates";
import type { IsiLaporan } from "./types";

export const MAKS_ISI_JSON = 45000;

const PESAN_PRIBADI = "Laporan tidak boleh memuat email atau nomor telepon";
const PESAN_PANJANG = "Laporan terlalu panjang";

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const HP = /(?<!\d)(?:\+62|62|0)8\d{7,11}(?!\d)/;

export function memuatDataPribadi(teks: string): boolean {
  if (EMAIL.test(teks)) return true;
  return HP.test(teks.replace(/[\s.\-]/g, ""));
}

const teks = (min: number, max: number, nama: string) =>
  z
    .string({ error: `${nama} wajib diisi` })
    .trim()
    .min(min, `${nama} wajib diisi`)
    .max(max, `${nama} maksimal ${max} karakter`);

const tanggal = z
  .string({ error: "Tanggal wajib diisi" })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
  .refine((s) => addDays(s, 0) === s, "Tanggal tidak valid");

const judul = teks(1, 120, "Judul");

const isiSchema = z.object({
  ringkasan: teks(1, 2000, "Ringkasan"),
  temuan: z
    .array(
      z.object({
        judul: teks(1, 160, "Judul temuan"),
        isi: teks(1, 2000, "Isi temuan"),
        angka: z
          .array(
            z.object({
              label: teks(1, 60, "Label angka"),
              nilai: teks(1, 60, "Nilai angka"),
            }),
          )
          .max(8, "Angka maksimal 8 item"),
      }),
    )
    .min(1, "Temuan minimal 1 item")
    .max(12, "Temuan maksimal 12 item"),
  usulan: z
    .array(
      z.object({
        judul: teks(1, 160, "Judul usulan"),
        alasan: teks(1, 1000, "Alasan usulan"),
      }),
    )
    .max(12, "Usulan maksimal 12 item"),
});

/** Bentuk isi saja, tanpa batas panjang: untuk memeriksa baris yang sudah tersimpan. */
export const isiBentukSchema = z.object({
  ringkasan: z.string(),
  temuan: z.array(
    z.object({
      judul: z.string(),
      isi: z.string(),
      angka: z.array(z.object({ label: z.string(), nilai: z.string() })),
    }),
  ),
  usulan: z.array(z.object({ judul: z.string(), alasan: z.string() })),
});

export const laporanBaruSchema = z
  .object({
    programId: teks(1, 100, "Program"),
    dari: tanggal,
    sampai: tanggal,
    judul,
    status: z.enum(["draf", "siap dibahas"], { error: "Status tidak valid" }).default("siap dibahas"),
    isi: isiSchema,
  })
  .refine((v) => v.dari <= v.sampai, {
    message: "Tanggal dari tidak boleh setelah tanggal sampai",
    path: ["dari"],
  });

export const laporanUbahSchema = z
  .object({
    judul: judul.optional(),
    status: z.enum(["draf", "siap dibahas", "sudah dibahas"], { error: "Status tidak valid" }).optional(),
    isi: isiSchema.optional(),
  })
  .refine((v) => v.judul !== undefined || v.status !== undefined || v.isi !== undefined, {
    message: "Minimal satu field harus diisi",
  });

function semuaTeks(judulLaporan: string | undefined, isi: IsiLaporan | undefined): string[] {
  const out: string[] = [];
  if (judulLaporan !== undefined) out.push(judulLaporan);
  if (isi) {
    out.push(isi.ringkasan);
    for (const t of isi.temuan) {
      out.push(t.judul, t.isi);
      for (const a of t.angka) out.push(a.label, a.nilai);
    }
    for (const u of isi.usulan) out.push(u.judul, u.alasan);
  }
  return out;
}

type Hasil<T> = { ok: true; data: T } | { ok: false; error: string };

function periksa<T extends { judul?: string; isi?: IsiLaporan }>(
  parsed: z.ZodSafeParseResult<T>,
): Hasil<T> {
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data laporan tidak valid" };
  }
  const { judul: j, isi } = parsed.data;
  if (semuaTeks(j, isi).some(memuatDataPribadi)) return { ok: false, error: PESAN_PRIBADI };
  if (isi && JSON.stringify(isi).length > MAKS_ISI_JSON) return { ok: false, error: PESAN_PANJANG };
  return { ok: true, data: parsed.data };
}

export function parseLaporanBaru(raw: unknown): Hasil<z.infer<typeof laporanBaruSchema>> {
  return periksa(laporanBaruSchema.safeParse(raw));
}

export function parseLaporanUbah(raw: unknown): Hasil<z.infer<typeof laporanUbahSchema>> {
  return periksa(laporanUbahSchema.safeParse(raw));
}
