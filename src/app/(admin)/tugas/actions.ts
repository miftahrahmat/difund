"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../../auth";
import { isOwner } from "../../../lib/auth/isOwner";
import { arsipkanBilaPerlu } from "../../../lib/aksi/jalankan";
import { jenisMeta } from "../../../lib/aksi/types";
import { getEnv } from "../../../lib/env";
import { safeMessage } from "../../../lib/safeMessage";
import {
  AlurTidakBoleh,
  buatKeputusanPemilik,
  buatPesananKonten,
  konfirmasiKeputusan,
  periksaUbahStatusPemilik,
  tolakKeputusan,
  ubahStatusTugasPemilik,
  type Repos,
} from "../../../lib/tugas/alur";
import { createKerjaRepo } from "../../../lib/tugas/createRepo";
import { parseEditKeputusan, parseKeputusanPemilik, parsePesanKonten } from "../../../lib/tugas/schema";
import type { TugasStatus } from "../../../lib/tugas/types";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const TIDAK_ADA = "Tidak ditemukan";

async function pemilik(): Promise<boolean> {
  const session = await auth();
  return isOwner(session?.user?.email, getEnv().OWNER_EMAIL);
}

type KerjaRepo = Repos & Awaited<ReturnType<typeof createKerjaRepo>>;

/** Jalankan dengan repo; galat diubah jadi hasil aman (tanpa rahasia). */
async function jalankan<T>(fn: (r: KerjaRepo) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn(await createKerjaRepo());
  } catch (e) {
    if (e instanceof AlurTidakBoleh) return { ok: false, error: e.message };
    return { ok: false, error: safeMessage(e) };
  }
}

function segarkanKeputusan(id: string) {
  revalidatePath("/tugas");
  revalidatePath(`/tugas/keputusan/${id}`);
}

export async function catatKeputusan(input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!(await pemilik())) return { ok: false, error: "Belum login" };
  const p = parseKeputusanPemilik(input);
  if (!p.ok) return { ok: false, error: p.error };
  return jalankan(async (r) => {
    const { keputusan } = await buatKeputusanPemilik(r, p.data);
    segarkanKeputusan(keputusan.id);
    return { ok: true, data: { id: keputusan.id } };
  });
}

export async function pesanKonten(input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!(await pemilik())) return { ok: false, error: "Belum login" };
  const p = parsePesanKonten(input);
  if (!p.ok) return { ok: false, error: p.error };
  return jalankan(async (r) => {
    const program = (await r.config.listPrograms()).find((x) => x.id === p.data.programId && x.aktif);
    if (!program) return { ok: false, error: "Program tidak ditemukan atau tidak aktif" };
    const { keputusan } = await buatPesananKonten(r, p.data);
    segarkanKeputusan(keputusan.id);
    return { ok: true, data: { id: keputusan.id } };
  });
}

export async function konfirmasiKeputusanAction(id: string, edit: unknown): Promise<ActionResult> {
  if (!(await pemilik())) return { ok: false, error: "Belum login" };
  const p = parseEditKeputusan(edit);
  if (!p.ok) return { ok: false, error: p.error };
  return jalankan(async (r) => {
    const hasil = await konfirmasiKeputusan(r, id, p.data);
    if (!hasil) return { ok: false, error: TIDAK_ADA };
    segarkanKeputusan(id);
    return { ok: true };
  });
}

export async function tolakKeputusanAction(id: string): Promise<ActionResult> {
  if (!(await pemilik())) return { ok: false, error: "Belum login" };
  return jalankan(async (r) => {
    const hasil = await tolakKeputusan(r, id);
    if (!hasil) return { ok: false, error: TIDAK_ADA };
    segarkanKeputusan(id);
    return { ok: true };
  });
}

/**
 * Iklan PAUSED yang sudah dibuat diarsipkan dulu di Meta sebelum revisi atau batal: untuk tugas Meta itu sendiri,
 * dan saat membatalkan induk, untuk setiap sub-tugas Meta yang ikut dibatalkan. Aturan status dan catatan
 * diperiksa sebelumnya. Mengembalikan pesan galat bila pengarsipan gagal (status tugas tidak diubah),
 * atau null bila boleh lanjut.
 */
async function arsipkanIklanDulu(r: KerjaRepo, id: string, ke: TugasStatus, catatan?: string): Promise<string | null> {
  if (ke !== "revisi" && ke !== "dibatalkan") return null;
  const t = await r.tugas.get(id);
  if (!t) return null;
  const sasaran = jenisMeta(t.jenis) ? [t.id] : [];
  if (ke === "dibatalkan" && t.indukId === "") {
    // sama dengan kaskade di ubahStatusTugasPemilik: anak yang belum disetujui/dibatalkan ikut dibatalkan
    for (const a of await r.tugas.list({ indukId: id })) {
      if (jenisMeta(a.jenis) && a.status !== "disetujui" && a.status !== "dibatalkan") sasaran.push(a.id);
    }
  }
  if (sasaran.length === 0) return null;
  periksaUbahStatusPemilik(t, ke, catatan);
  // Aksi sudah dijalankan di Meta (mis. iklan sudah ACTIVE) tetapi tugas belum tuntas: revisi atau batal akan
  // membuat Difund kehilangan acuan ke iklan itu. Pemilik harus menuntaskan tugas lebih dulu.
  for (const tugasId of sasaran) {
    const [tg, ak] = await Promise.all([r.tugas.get(tugasId), r.aksi.getByTugas(tugasId)]);
    if (tg && ak?.status === "selesai" && tg.status === "menunggu persetujuan") {
      const tombol = tg.jenis === "iklan baru" || tg.jenis === "kampanye baru" ? "Tayangkan" : "Setujui & jalankan";
      throw new AlurTidakBoleh(
        `Aksi untuk "${tg.judul}" sudah dijalankan di Meta, tetapi tugasnya belum tuntas. Tekan ${tombol} untuk menuntaskan tugas dulu, baru revisi atau batalkan.`,
      );
    }
  }
  const d = { repos: r, fetchImpl: fetch, now: () => new Date() };
  for (const tugasId of sasaran) {
    try {
      await arsipkanBilaPerlu(d, tugasId);
    } catch (e) {
      if (e instanceof AlurTidakBoleh) throw e;
      return `Gagal mengarsipkan iklan di Meta: ${safeMessage(e)}`;
    }
  }
  return null;
}

async function ubahTugas(id: string, ke: TugasStatus, catatan?: string): Promise<ActionResult> {
  if (!(await pemilik())) return { ok: false, error: "Belum login" };
  return jalankan(async (r) => {
    const galatArsip = await arsipkanIklanDulu(r, id, ke, catatan);
    if (galatArsip) return { ok: false, error: galatArsip };
    const hasil = await ubahStatusTugasPemilik(r, id, ke, catatan);
    if (!hasil) return { ok: false, error: TIDAK_ADA };
    // pembatalan induk ikut membatalkan sub-tugas: segarkan semua halaman /tugas
    if (ke === "dibatalkan") revalidatePath("/tugas", "layout");
    revalidatePath("/tugas");
    revalidatePath(`/tugas/${id}`);
    if (hasil.keputusanId) revalidatePath(`/tugas/keputusan/${hasil.keputusanId}`);
    return { ok: true };
  });
}

export async function setujuiTugas(id: string): Promise<ActionResult> {
  return ubahTugas(id, "disetujui");
}

export async function mintaRevisiTugas(id: string, catatan: string): Promise<ActionResult> {
  return ubahTugas(id, "revisi", catatan);
}

export async function batalkanTugas(id: string): Promise<ActionResult> {
  return ubahTugas(id, "dibatalkan");
}
