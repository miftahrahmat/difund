"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../../auth";
import { isOwner } from "../../../lib/auth/isOwner";
import { getEnv } from "../../../lib/env";
import { safeMessage } from "../../../lib/safeMessage";
import {
  AlurTidakBoleh,
  buatKeputusanPemilik,
  konfirmasiKeputusan,
  tolakKeputusan,
  ubahStatusTugasPemilik,
  type Repos,
} from "../../../lib/tugas/alur";
import { createKerjaRepo } from "../../../lib/tugas/createRepo";
import { parseEditKeputusan, parseKeputusanPemilik } from "../../../lib/tugas/schema";
import type { TugasStatus } from "../../../lib/tugas/types";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const TIDAK_ADA = "Tidak ditemukan";

async function pemilik(): Promise<boolean> {
  const session = await auth();
  return isOwner(session?.user?.email, getEnv().OWNER_EMAIL);
}

/** Jalankan dengan repo; galat diubah jadi hasil aman (tanpa rahasia). */
async function jalankan<T>(fn: (r: Repos) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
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

async function ubahTugas(id: string, ke: TugasStatus, catatan?: string): Promise<ActionResult> {
  if (!(await pemilik())) return { ok: false, error: "Belum login" };
  return jalankan(async (r) => {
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
