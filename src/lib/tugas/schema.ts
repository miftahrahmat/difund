import { z } from "zod";
import { memuatDataPribadi } from "../laporan/schema";
import { JENIS_PESANAN } from "./pesanan";
import { JENIS_TUGAS, PERAN } from "./types";

export const MAKS_SUB_TUGAS = 16;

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

const pesanKontenSchema = z
  .object({
    programId: wajib(100, "Program"),
    jenis: z.enum(JENIS_PESANAN, { error: "Jenis pesanan tidak valid" }),
    // Divalidasi per jenis di superRefine; untuk "copy saja" diabaikan sepenuhnya.
    varian: z.unknown(),
    judul: wajib(120, "Judul pesanan"),
    brief: z
      .string({ error: "Brief wajib diisi" })
      .trim()
      .min(20, "Brief minimal 20 karakter")
      .max(2000, "Brief maksimal 2000 karakter"),
  })
  .superRefine((d, ctx) => {
    if (d.jenis === "copy saja") return;
    const bulat = z.number().int().safeParse(d.varian);
    if (!bulat.success) {
      ctx.addIssue({ code: "custom", path: ["varian"], message: "Jumlah varian tidak valid" });
      return;
    }
    const [min, maks, nama] = d.jenis === "konten gambar" ? [1, 4, "konten gambar"] : [1, 2, "video"];
    if (bulat.data < min || bulat.data > maks) {
      ctx.addIssue({ code: "custom", path: ["varian"], message: `Jumlah varian ${nama} ${min}–${maks}` });
    }
  })
  .transform((d) => ({ ...d, varian: d.jenis === "copy saja" ? 1 : (d.varian as number) }));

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
export type PesanKontenInput = {
  programId: string;
  jenis: (typeof JENIS_PESANAN)[number];
  varian: number;
  judul: string;
  brief: string;
};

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

/** Pesanan konten dari pemilik: judul dan brief ditolak bila memuat email atau nomor telepon. */
export function parsePesanKonten(raw: unknown): Hasil<PesanKontenInput> {
  return olah(pesanKontenSchema.safeParse(raw), (d) => [d.judul, d.brief]);
}
