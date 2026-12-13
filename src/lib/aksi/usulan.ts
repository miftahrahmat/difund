import { z } from "zod";
import type { Program } from "../config/types";
import { memuatDataPribadi } from "../laporan/schema";
import type { Repos } from "../tugas/alur";
import type { Keputusan, Tugas } from "../tugas/types";
import type { AksiRepo } from "./repo";
import { PESAN_PRIBADI, parseAksiAgen } from "./schema";
import { jenisMeta, type AksiMeta, type RincianAnggaran, type RincianJeda, type RincianTarget } from "./types";
import { validasiAksi, type DepsValidasi } from "./validasi";

/** Usulan dari pemantauan iklan ditolak; `status` = status HTTP (400 rincian tidak sah, 409 usulan dobel). */
export class UsulanDitolak extends Error {
  constructor(
    message: string,
    readonly status: 400 | 409,
  ) {
    super(message);
    this.name = "UsulanDitolak";
  }
}

export const JENIS_USULAN = ["jeda iklan", "ubah anggaran", "ubah target"] as const;
export type JenisUsulan = (typeof JENIS_USULAN)[number];

export const LABEL_PEMANTAUAN = "Dari pemantauan iklan";

const skemaUsulan = z.object(
  {
    jenis: z.enum(JENIS_USULAN, { error: "Jenis usulan harus jeda iklan, ubah anggaran, atau ubah target" }),
    judul: z
      .string({ error: "Judul wajib diisi" })
      .trim()
      .min(1, "Judul wajib diisi")
      .max(160, "Judul maksimal 160 karakter"),
    isi: z.string({ error: "Isi harus berupa teks" }).trim().max(2000, "Isi maksimal 2000 karakter").default(""),
    aksi: z.unknown().refine((v) => v !== undefined, { message: "Aksi wajib diisi" }),
  },
  { error: "Body harus berupa objek JSON" },
);

export type InputUsulan = { jenis: JenisUsulan; judul: string; isi: string; aksi: unknown };

/** Body POST usulan; judul dan isi dijaga dari data pribadi (rincian aksi dijaga di `buatUsulan`). */
export function parseUsulan(raw: unknown): { ok: true; data: InputUsulan } | { ok: false; error: string } {
  const parsed = skemaUsulan.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  const d = parsed.data;
  if ([d.judul, d.isi].some(memuatDataPribadi)) return { ok: false, error: PESAN_PRIBADI };
  return { ok: true, data: { jenis: d.jenis, judul: d.judul, isi: d.isi, aksi: d.aksi } };
}

/** Objek Meta yang diubah aksi: jeda dan anggaran memakai `targetId`, target memakai `adsetId`; lainnya null. */
export function targetKunci(r: AksiMeta["rincian"]): string | null {
  if ("kampanye" in r || "kontenTugasId" in r) return null;
  if ("adsetId" in r) return (r as RincianTarget).adsetId;
  return (r as RincianJeda | RincianAnggaran).targetId;
}

/** Tugas Meta tingkat atas tanpa keputusan: lahir dari usulan pemantauan iklan. */
export function tugasDariPemantauan(t: Pick<Tugas, "jenis" | "keputusanId" | "indukId">): boolean {
  return jenisMeta(t.jenis) && t.keputusanId === "" && t.indukId === "";
}

/** Keputusan yang dikirim agen dari pemantauan iklan (`rapatId` `pemantauan-<yyyy-mm-dd>`). */
export function keputusanDariPemantauan(k: Pick<Keputusan, "rapatId">): boolean {
  return k.rapatId.startsWith("pemantauan-");
}

/** Tugas Meta program yang belum selesai (bukan `disetujui` atau `dibatalkan`) dengan objek Meta yang sama. */
async function usulanTerbuka(r: Repos & { aksi: AksiRepo }, programId: string, kunci: string): Promise<Tugas | null> {
  const [tugas, aksi] = await Promise.all([
    r.tugas.list({ programId, status: ["antre", "dikerjakan", "menunggu persetujuan", "revisi"] }),
    r.aksi.list({ programId }),
  ]);
  const kunciTugas = new Map(aksi.map((a) => [a.tugasId, targetKunci(a.rincian)]));
  return tugas.find((t) => jenisMeta(t.jenis) && kunciTugas.get(t.id) === kunci) ?? null;
}

/**
 * Usulan aksi dari pemantauan iklan: tugas tingkat atas `pengelola iklan` tanpa keputusan, langsung
 * `menunggu persetujuan`, plus aksinya berstatus `rencana`. Hanya membaca Meta (GET).
 * Rincian tidak sah → UsulanDitolak 400; usulan terbuka untuk objek yang sama → UsulanDitolak 409;
 * aturan aksi → AksiDitolak (dari `validasiAksi`).
 */
export async function buatUsulan(
  d: DepsValidasi & { repos: Repos & { aksi: AksiRepo } },
  program: Program,
  input: { jenis: JenisUsulan; judul: string; isi: string; aksi: unknown },
): Promise<{ tugas: Tugas; aksi: AksiMeta }> {
  const parsed = parseAksiAgen(input.jenis, input.aksi);
  if (!parsed.ok) throw new UsulanDitolak(parsed.error, 400);

  const kunci = targetKunci(parsed.data);
  if (kunci !== null) {
    const ada = await usulanTerbuka(d.repos, program.id, kunci);
    if (ada) throw new UsulanDitolak(`Usulan untuk objek ini masih menunggu (${ada.id})`, 409);
  }

  const rincian = await validasiAksi(d, { jenis: input.jenis, programId: program.id }, program, parsed.data);
  const [tugas] = await d.repos.tugas.createMany([
    {
      keputusanId: "",
      indukId: "",
      programId: program.id,
      jenis: input.jenis,
      peran: "pengelola iklan",
      judul: input.judul,
      isi: input.isi,
      status: "menunggu persetujuan",
      hasil: (rincian as RincianJeda | RincianAnggaran | RincianTarget).alasan,
    },
  ]);
  const aksi = await d.repos.aksi.simpanRencana({ tugasId: tugas.id, programId: program.id, jenis: input.jenis, rincian });
  await d.repos.riwayat.append([
    {
      waktu: new Date().toISOString(),
      objek: "tugas",
      objekId: tugas.id,
      dari: "",
      ke: tugas.status,
      pelaku: "pengelola iklan",
      catatan: "",
    },
  ]);
  return { tugas, aksi };
}
