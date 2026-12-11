import { z } from "zod";
import { memuatDataPribadi } from "../laporan/schema";
import { JENIS_TUGAS, PERAN } from "./types";

export const MAKS_SUB_TUGAS = 10;

const PESAN_PRIBADI = "Isi tidak boleh memuat email atau nomor telepon";

const wajib = (max: number, nama: string) =>
  z
    .string({ error: `${nama} wajib diisi` })
    .trim()
    .min(1, `${nama} wajib diisi`)
    .max(max, `${nama} maksimal ${max} karakter`);

const opsional = (max: number, nama: string) =>
  z
    .string({ error: `${nama} harus berupa teks` })
    .trim()
    .max(max, `${nama} maksimal ${max} karakter`)
    .default("");

const jenis = z.enum(JENIS_TUGAS, { error: "Jenis tugas tidak valid" });
const peran = z.enum(PERAN, { error: "Peran tidak valid" });

const rencana = z
  .array(z.object({ jenis, peran, judul: wajib(160, "Judul tugas") }), { error: "Rencana wajib diisi" })
  .min(1, "Rencana minimal 1 item")
  .max(6, "Rencana maksimal 6 item");

const keputusanAgenSchema = z.object({
  programId: wajib(100, "Program"),
  laporanId: opsional(100, "Laporan"),
  rapatId: wajib(200, "Rapat"),
  rapatJudul: opsional(200, "Judul rapat"),
  teks: wajib(500, "Teks keputusan"),
  kutipan: opsional(1000, "Kutipan"),
  rencana,
});

const keputusanPemilikSchema = keputusanAgenSchema.extend({
  rapatId: opsional(200, "Rapat"),
});

const editKeputusanSchema = z.object({
  teks: wajib(500, "Teks keputusan").optional(),
  kutipan: z
    .string({ error: "Kutipan harus berupa teks" })
    .trim()
    .max(1000, "Kutipan maksimal 1000 karakter")
    .optional(),
  rencana: rencana.optional(),
});

const subTugasSchema = z.object({
  indukId: wajib(100, "Induk"),
  jenis: jenis.refine((j) => j !== "umum", { message: "Sub-tugas tidak boleh berjenis umum" }),
  peran,
  judul: wajib(160, "Judul"),
  isi: opsional(5000, "Isi"),
});

const ubahTugasSchema = z
  .object({
    status: z.enum(["dikerjakan", "menunggu persetujuan"], { error: "Status tidak valid" }).optional(),
    hasil: z.string({ error: "Hasil harus berupa teks" }).trim().max(20000, "Hasil maksimal 20000 karakter").optional(),
  })
  .refine((v) => v.status !== undefined || v.hasil !== undefined, {
    message: "Minimal satu field harus diisi",
  });

type Hasil<T> = { ok: true; data: T } | { ok: false; error: string };

function olah<T>(
  parsed: z.ZodSafeParseResult<T>,
  teksDari: ((d: T) => string[]) | null,
): Hasil<T> {
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  if (teksDari && teksDari(parsed.data).some(memuatDataPribadi)) return { ok: false, error: PESAN_PRIBADI };
  return { ok: true, data: parsed.data };
}

export type KeputusanAgenInput = z.infer<typeof keputusanAgenSchema>;
export type KeputusanPemilikInput = z.infer<typeof keputusanPemilikSchema>;
export type EditKeputusanInput = z.infer<typeof editKeputusanSchema>;
export type SubTugasAgenInput = z.infer<typeof subTugasSchema>;
export type UbahTugasAgenInput = z.infer<typeof ubahTugasSchema>;

export function parseKeputusanAgen(raw: unknown): Hasil<KeputusanAgenInput> {
  return olah(keputusanAgenSchema.safeParse(raw), (d) => [
    d.rapatJudul,
    d.teks,
    d.kutipan,
    ...d.rencana.map((r) => r.judul),
  ]);
}

export function parseKeputusanPemilik(raw: unknown): Hasil<KeputusanPemilikInput> {
  return olah(keputusanPemilikSchema.safeParse(raw), null);
}

/** Sunting keputusan oleh pemilik saat konfirmasi: semua field opsional, tanpa penjaga data pribadi. */
export function parseEditKeputusan(raw: unknown): Hasil<EditKeputusanInput> {
  return olah(editKeputusanSchema.safeParse(raw ?? {}), null);
}

export function parseSubTugasAgen(raw: unknown): Hasil<SubTugasAgenInput> {
  return olah(subTugasSchema.safeParse(raw), (d) => [d.judul, d.isi]);
}

export function parseUbahTugasAgen(raw: unknown): Hasil<UbahTugasAgenInput> {
  return olah(ubahTugasSchema.safeParse(raw), (d) => (d.hasil !== undefined ? [d.hasil] : []));
}
